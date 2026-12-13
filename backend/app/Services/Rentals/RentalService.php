<?php

namespace App\Services\Rentals;

use App\Models\InventoryUnit;
use App\Models\Product;
use App\Models\RentalOrder;
use App\Models\User;
use App\Repositories\Catalog\InventoryRepository;
use App\Repositories\Catalog\ProductRepository;
use App\Repositories\Rentals\RentalRepository;
use App\Services\Catalog\InventoryService;
use Carbon\CarbonImmutable;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class RentalService
{
    private const TRANSITIONS = [
        'pending' => ['confirmed', 'cancelled'],
        'confirmed' => ['ready_for_pickup', 'cancelled'],
        'ready_for_pickup' => ['renting', 'cancelled'],
        'renting' => ['returned'],
        'returned' => ['completed'],
    ];

    public function __construct(
        private readonly RentalRepository $rentals,
        private readonly ProductRepository $products,
        private readonly InventoryRepository $units,
        private readonly InventoryService $inventory,
    ) {}

    public function quote(array $data): array
    {
        [$starts, $ends, $days] = $this->dates($data);
        $product = $this->products->findPublic((string) $data['product_id'], null);
        $this->ensureRentable($product);

        return [
            'available' => $this->rentals->availability($product->id, $starts, $ends),
            'days' => $days,
            'rental_amount' => $product->rental_price * $days,
            'deposit_amount' => $product->rental_deposit,
        ];
    }

    public function index(?int $userId): LengthAwarePaginator
    {
        return $this->rentals->index($userId);
    }

    public function book(int $userId, array $data): RentalOrder
    {
        [$starts, $ends, $days] = $this->dates($data);

        return DB::transaction(function () use ($userId, $data, $starts, $ends, $days): RentalOrder {
            $product = $this->products->loaded($this->products->lock((int) $data['product_id']));
            $this->ensureRentable($product);
            $unit = $this->rentals->pickUnit($product->id, $starts, $ends);
            if (! $unit) {
                throw ValidationException::withMessages(['starts_at' => 'Không còn thiết bị trống trong khoảng thời gian này.']);
            }
            $order = $this->rentals->create([
                'user_id' => $userId, 'product_id' => $product->id, 'inventory_unit_id' => $unit->id,
                'code' => 'RENT-'.Str::upper(Str::random(16)), 'product_name' => $product->name,
                'starts_at' => $starts, 'ends_at' => $ends, 'status' => 'pending',
                'hold_expires_at' => min(now()->addMinutes(max(1, config('commerce.rental.hold_minutes'))), $starts),
                'daily_rate' => $product->rental_price, 'rental_amount' => $product->rental_price * $days,
                'deposit_amount' => $product->rental_deposit,
            ]);
            $this->rentals->event($order, $userId, 'pending');

            return $this->rentals->find($order->id, $userId);
        }, 3);
    }

    public function transition(User $actor, int $id, array $data, bool $admin): RentalOrder
    {
        $knownOrder = $this->rentals->find($id, $admin ? null : $actor->id);
        $status = $data['status'];

        return DB::transaction(function () use ($actor, $knownOrder, $status, $data, $admin): RentalOrder {
            $product = $this->products->lock($knownOrder->product_id, includeDeleted: true);
            $order = $this->rentals->lock($knownOrder->id);
            if (! $admin && ($status !== 'cancelled' || $order->status !== 'pending')) {
                abort(409, 'Đơn thuê đã được xử lý.');
            }
            if (! in_array($status, self::TRANSITIONS[$order->status] ?? [], true)) {
                throw ValidationException::withMessages(['status' => 'Không thể chuyển trạng thái đơn thuê.']);
            }

            $attributes = ['status' => $status];
            if ($status === 'confirmed') {
                $unit = $this->units->lockUnit($product->id, $order->inventory_unit_id);
                if ($order->hold_expires_at->isPast() || $unit->status !== 'available') {
                    throw ValidationException::withMessages(['status' => 'Lượt giữ chỗ đã hết hạn hoặc thiết bị không còn sẵn sàng.']);
                }
            } elseif ($status === 'renting') {
                if ($this->rentals->unitIsRented($order->inventory_unit_id, $order->id)) {
                    throw ValidationException::withMessages(['status' => 'Thiết bị chưa được trả từ đơn thuê trước.']);
                }
                $received = (int) ($data['deposit_received'] ?? 0);
                if ($received !== $order->deposit_amount) {
                    throw ValidationException::withMessages(['deposit_received' => 'Số tiền cọc phải khớp mức trên đơn.']);
                }
                $attributes['deposit_received'] = $received;
            } elseif ($status === 'returned') {
                $daysLate = max(0, (int) ceil((now()->timestamp - $order->ends_at->timestamp) / 86400));
                $attributes += [
                    'returned_at' => now(),
                    'late_fee' => $daysLate * max(0, config('commerce.rental.late_fee_per_day')),
                    'damage_fee' => (int) ($data['damage_fee'] ?? 0),
                ];
            } elseif ($status === 'completed') {
                $refund = (int) ($data['deposit_refunded'] ?? 0);
                if ($refund > $order->deposit_received) {
                    throw ValidationException::withMessages(['deposit_refunded' => 'Tiền hoàn không thể vượt tiền cọc đã nhận.']);
                }
                $attributes['deposit_refunded'] = $refund;
            }
            $this->rentals->update($order, $attributes);
            $this->rentals->event($order, $actor->id, $status, $data['notes'] ?? null);

            return $this->rentals->find($order->id, $admin ? null : $actor->id);
        }, 3);
    }

    public function maintenance(int $productId, int $unitId, int $actor, bool $enabled): InventoryUnit
    {
        return DB::transaction(function () use ($productId, $unitId, $actor, $enabled): InventoryUnit {
            $product = $this->products->lock($productId);
            $unit = $this->units->lockUnit($productId, $unitId);
            $expected = $enabled ? 'available' : 'maintenance';
            if ($unit->status !== $expected || ($enabled && $this->rentals->unitIsReserved($unitId))) {
                throw ValidationException::withMessages(['maintenance' => 'Thiết bị có lịch thuê hoặc không ở trạng thái phù hợp.']);
            }
            $this->inventory->changeStock($product, $enabled ? -1 : 1, 'Bảo trì '.$unit->serial, $actor);

            return $this->units->updateUnit($unit, ['status' => $enabled ? 'maintenance' : 'available']);
        }, 3);
    }

    public function markRentPaid(int $id, int $actorId): RentalOrder
    {
        return DB::transaction(function () use ($id, $actorId): RentalOrder {
            $order = $this->rentals->lock($id);
            abort_if(in_array($order->status, ['pending', 'cancelled'], true), 409, 'Lịch thuê chưa được xác nhận.');
            if ($order->rent_paid_at === null) {
                $this->rentals->update($order, ['rent_paid_at' => now(), 'rent_paid_by' => $actorId]);
                $this->rentals->event($order, $actorId, 'rent_paid');
            }

            return $this->rentals->find($id, null);
        }, 3);
    }

    private function ensureRentable(Product $product): void
    {
        if (! $product->is_active || ! $product->category?->is_active || $product->rental_price === null) {
            throw ValidationException::withMessages(['product_id' => 'Sản phẩm không cho thuê.']);
        }
    }

    private function dates(array $data): array
    {
        $starts = CarbonImmutable::parse($data['starts_at'])->utc();
        $ends = CarbonImmutable::parse($data['ends_at'])->utc();
        $days = (int) ceil(($ends->timestamp - $starts->timestamp) / 86400);
        if ($starts->isPast() || $days < 1 || $days > config('commerce.rental.max_days')) {
            throw ValidationException::withMessages(['ends_at' => 'Khoảng thời gian thuê không hợp lệ.']);
        }

        return [$starts, $ends, $days];
    }
}
