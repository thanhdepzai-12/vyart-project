<?php

namespace App\Repositories\Catalog;

use App\Models\InventoryMovement;
use App\Models\InventoryUnit;
use App\Models\Product;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;

class InventoryRepository
{
    public function movement(Product $product, ?int $actor, int $delta, string $reason): InventoryMovement
    {
        return InventoryMovement::query()->create([
            'product_id' => $product->id, 'actor_id' => $actor, 'delta' => $delta,
            'stock_after' => $product->stock, 'reason' => $reason,
        ]);
    }

    public function history(int $id): LengthAwarePaginator
    {
        return InventoryMovement::query()->where('product_id', $id)->latest('id')->paginate();
    }

    public function units(int $id): Collection
    {
        return InventoryUnit::query()->where('product_id', $id)->orderBy('serial')->get();
    }

    public function createUnit(int $id, string $serial): InventoryUnit
    {
        return InventoryUnit::query()->create(['product_id' => $id, 'serial' => $serial])->refresh();
    }

    public function lockUnit(int $productId, int $unitId): InventoryUnit
    {
        return InventoryUnit::query()->where('product_id', $productId)->lockForUpdate()->findOrFail($unitId);
    }

    public function updateUnit(InventoryUnit $unit, array $attributes): InventoryUnit
    {
        $unit->update($attributes);

        return $unit;
    }

    public function availableForSale(int $productId, int $quantity): Collection
    {
        return InventoryUnit::query()->where('product_id', $productId)->where('status', 'available')
            ->whereDoesntHave('rentals', fn ($rentals) => $rentals->blocksInventory())
            ->orderBy('id')->limit($quantity)->lockForUpdate()->get();
    }

    public function releaseSale(int $productId, int $orderId, bool $sold): void
    {
        InventoryUnit::query()->where('product_id', $productId)->where('sale_order_id', $orderId)
            ->where('status', 'sale_reserved')->update([
                'status' => $sold ? 'sold' : 'available', 'sale_order_id' => $sold ? $orderId : null,
            ]);
    }

    public function hasUnits(int $productId): bool
    {
        return InventoryUnit::query()->where('product_id', $productId)->exists();
    }
}
