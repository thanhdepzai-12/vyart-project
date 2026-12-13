<?php

namespace App\Repositories\Rentals;

use App\Models\InventoryUnit;
use App\Models\RentalEvent;
use App\Models\RentalOrder;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

class RentalRepository
{
    public function index(?int $userId): LengthAwarePaginator
    {
        return $this->orders($userId)->latest('id')->paginate(30);
    }

    public function find(int $id, ?int $userId): RentalOrder
    {
        return $this->orders($userId)->findOrFail($id);
    }

    public function lock(int $id): RentalOrder
    {
        return RentalOrder::query()->lockForUpdate()->findOrFail($id);
    }

    public function availability(int $productId, CarbonImmutable $starts, CarbonImmutable $ends): int
    {
        return $this->freeUnits($productId, $starts, $ends)->count();
    }

    public function pickUnit(int $productId, CarbonImmutable $starts, CarbonImmutable $ends): ?InventoryUnit
    {
        return $this->freeUnits($productId, $starts, $ends)->orderBy('id')->lockForUpdate()->first();
    }

    public function create(array $data): RentalOrder
    {
        return RentalOrder::query()->create($data);
    }

    public function update(RentalOrder $order, array $data): RentalOrder
    {
        $order->update($data);

        return $order;
    }

    public function event(RentalOrder $order, int $actor, string $type, ?string $notes = null): RentalEvent
    {
        return $order->events()->create(['actor_id' => $actor, 'type' => $type, 'notes' => $notes]);
    }

    public function unitIsReserved(int $id): bool
    {
        return RentalOrder::query()->where('inventory_unit_id', $id)->blocksInventory()->exists();
    }

    public function unitIsRented(int $id, int $exceptOrder): bool
    {
        return RentalOrder::query()->where('inventory_unit_id', $id)->where('id', '!=', $exceptOrder)
            ->where('status', 'renting')->exists();
    }

    private function orders(?int $userId): Builder
    {
        return RentalOrder::query()->when($userId !== null, fn (Builder $query) => $query->where('user_id', $userId))
            ->with(['unit', 'events']);
    }

    private function freeUnits(int $productId, CarbonImmutable $starts, CarbonImmutable $ends): Builder
    {
        return InventoryUnit::query()->where('product_id', $productId)->where('status', 'available')
            ->whereDoesntHave('rentals', fn (Builder $rentals) => $rentals->blocksInventory()
                ->where(fn (Builder $range) => $range->where(
                    fn (Builder $overlap) => $overlap->where('starts_at', '<', $ends)->where('ends_at', '>', $starts),
                )->orWhere(fn (Builder $overdue) => $overdue->where('status', 'renting')->where('ends_at', '<=', now()))));
    }
}
