<?php

namespace App\Repositories\Sales;

use App\Models\Order;
use App\Models\OrderStatusHistory;
use App\Models\Payment;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;

class OrderRepository
{
    public function index(?int $userId, array $filters): LengthAwarePaginator|CursorPaginator
    {
        $query = Order::query()->when($userId !== null, fn ($query) => $query->where('user_id', $userId));
        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }
        if (! empty($filters['from'])) {
            $query->where('created_at', '>=', CarbonImmutable::parse($filters['from'], 'Asia/Bangkok')->startOfDay()->utc());
        }
        if (! empty($filters['to'])) {
            $query->where('created_at', '<', CarbonImmutable::parse($filters['to'], 'Asia/Bangkok')->addDay()->startOfDay()->utc());
        }
        if (! empty($filters['q'])) {
            $term = '%'.$filters['q'].'%';
            $query->where(fn (Builder $search) => $search->whereLike('code', $term)
                ->orWhereLike('customer_info->fullName', $term)->orWhereLike('customer_info->phone', $term));
        }

        $query->with(['items', 'payment.proofs'])->withExists('sepayIntent')->latest('id');
        $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 30)));
        if (($filters['pagination'] ?? null) === 'cursor' || array_key_exists('cursor', $filters)) {
            return $query->cursorPaginate(
                perPage: $perPage,
                cursorName: 'cursor',
                cursor: isset($filters['cursor']) && is_string($filters['cursor']) && $filters['cursor'] !== ''
                    ? $filters['cursor']
                    : null,
            );
        }

        return $query->paginate($perPage);
    }

    public function find(int $id, ?int $userId): Order
    {
        return Order::query()->whereKey($id)->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['items', 'payment.proofs'])->firstOrFail();
    }

    public function byCheckoutKey(int $userId, string $key): ?Order
    {
        return Order::query()->where('user_id', $userId)->where('checkout_key', $key)
            ->with(['items', 'payment.proofs'])->first();
    }

    public function lock(int $id): Order
    {
        return Order::query()->with(['items', 'payment'])->lockForUpdate()->findOrFail($id);
    }

    public function create(array $data, array $items, string $method): Order
    {
        $order = Order::query()->create($data + ['status' => 'pending']);
        $order->items()->createMany($items);
        $order->payment()->create(['method' => $method, 'status' => 'unpaid', 'amount' => $order->total_amount]);

        return $order;
    }

    public function changeStatus(Order $order, string $status, ?int $actorId): Order
    {
        $order->update(['status' => $status]);
        OrderStatusHistory::query()->create(['order_id' => $order->id, 'status' => $status, 'actor_id' => $actorId]);

        return $order;
    }

    public function updateDelivery(Order $order, array $details): Order
    {
        $order->update(['customer_info' => $details]);

        return $order;
    }

    public function expiredHolds(): Collection
    {
        return Order::query()->where('status', 'pending')->where('hold_expires_at', '<=', now())
            ->whereHas('payment', fn ($payment) => $payment->whereIn('status', ['unpaid', 'failed']))
            ->orderBy('hold_expires_at')->limit(100)->get(['id']);
    }

    public function payment(int $orderId): Payment
    {
        return Payment::query()->where('order_id', $orderId)->lockForUpdate()->firstOrFail();
    }
}
