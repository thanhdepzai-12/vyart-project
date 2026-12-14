<?php

namespace App\Services\Sales;

use App\Models\Order;
use App\Models\User;
use App\Repositories\Catalog\ProductRepository;
use App\Repositories\Sales\OrderRepository;
use App\Services\Catalog\InventoryService;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderService
{
    private const TRANSITIONS = [
        'pending' => ['confirmed', 'cancelled'],
        'confirmed' => ['processing', 'cancelled'],
        'processing' => ['shipping', 'cancelled'],
        'shipping' => ['completed'],
    ];

    public function __construct(
        private readonly OrderRepository $orders,
        private readonly ProductRepository $products,
        private readonly InventoryService $inventory,
    ) {}

    public function index(?int $userId, array $filters): LengthAwarePaginator|CursorPaginator
    {
        return $this->orders->index($userId, $filters);
    }

    public function show(int $id, ?int $userId): Order
    {
        return $this->orders->find($id, $userId);
    }

    public function transition(User $actor, int $id, string $status, bool $admin): Order
    {
        return DB::transaction(function () use ($actor, $id, $status, $admin): Order {
            $order = $this->orders->lock($id);
            if (! $admin) {
                abort_unless($order->user_id === $actor->id, 404);
                abort_unless($order->status === 'pending' && $status === 'cancelled', 409, 'Đơn đã được xử lý.');
            }
            if (! in_array($status, self::TRANSITIONS[$order->status] ?? [], true)) {
                throw ValidationException::withMessages(['status' => 'Không thể chuyển sang trạng thái này.']);
            }
            if ($status === 'completed' && $order->payment->status !== 'paid') {
                throw ValidationException::withMessages(['status' => 'Cần ghi nhận thanh toán trước khi hoàn tất.']);
            }
            if ($status === 'shipping' && $order->payment->method === 'bank_transfer' && $order->payment->status !== 'paid') {
                throw ValidationException::withMessages(['status' => 'Cần xác nhận chuyển khoản trước khi giao.']);
            }
            $this->applyTransition($order, $status, $actor->id);

            return $this->orders->find($order->id, null);
        }, 3);
    }

    public function expireHolds(): int
    {
        $expired = 0;
        foreach ($this->orders->expiredHolds() as $candidate) {
            $expired += (int) DB::transaction(function () use ($candidate): bool {
                $order = $this->orders->lock($candidate->id);
                if ($order->status !== 'pending' || ! $order->hold_expires_at?->isPast()
                    || ! in_array($order->payment->status, ['unpaid', 'failed'], true)) {
                    return false;
                }
                $this->applyTransition($order, 'cancelled', null);

                return true;
            }, 3);
        }

        return $expired;
    }

    public function updateDelivery(int $id, array $details): Order
    {
        return DB::transaction(function () use ($id, $details): Order {
            $order = $this->orders->lock($id);
            abort_unless(in_array($order->status, ['pending', 'confirmed', 'processing'], true), 409, 'Đơn đã bàn giao hoặc kết thúc.');
            $this->orders->updateDelivery($order, $details);

            return $this->orders->find($id, null);
        }, 3);
    }

    private function applyTransition(Order $order, string $status, ?int $actorId): void
    {
        if (in_array($status, ['cancelled', 'completed'], true)) {
            foreach ($order->items->sortBy('product_id') as $item) {
                $product = $this->products->lock($item->product_id, includeDeleted: true);
                $this->inventory->releaseSale($product->id, $order->id, $status === 'completed');
                if ($status === 'cancelled') {
                    $this->inventory->changeStock($product, $item->quantity, 'Hoàn kho '.$order->code, $actorId);
                } else {
                    $this->products->update($product, ['sold_count' => $product->sold_count + $item->quantity]);
                }
            }
        }
        $this->orders->changeStatus($order, $status, $actorId);
    }
}
