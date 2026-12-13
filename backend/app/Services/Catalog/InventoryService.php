<?php

namespace App\Services\Catalog;

use App\Models\InventoryUnit;
use App\Models\Product;
use App\Repositories\Catalog\InventoryRepository;
use App\Repositories\Catalog\ProductRepository;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryService
{
    public function __construct(
        private readonly ProductRepository $products,
        private readonly InventoryRepository $inventory,
    ) {}

    public function adjust(int $id, int $actor, int $delta, string $reason): Product
    {
        return DB::transaction(function () use ($id, $actor, $delta, $reason): Product {
            $product = $this->products->lock($id);
            if ($product->rental_price !== null || $this->inventory->hasUnits($id)) {
                throw ValidationException::withMessages(['delta' => 'Thiết bị thuê được quản lý theo mã tài sản.']);
            }
            $this->changeStock($product, $delta, $reason, $actor);

            return $this->products->loaded($product);
        }, 3);
    }

    public function changeStock(Product $product, int $delta, string $reason, ?int $actor = null): void
    {
        $stock = $product->stock + $delta;
        if ($stock < 0 || $stock > 1_000_000_000) {
            throw ValidationException::withMessages(['stock' => 'Số lượng tồn kho không đủ hoặc vượt giới hạn.']);
        }
        $this->products->update($product, ['stock' => $stock]);
        $this->inventory->movement($product, $actor, $delta, $reason);
    }

    public function history(int $productId): LengthAwarePaginator
    {
        $this->products->admin($productId);

        return $this->inventory->history($productId);
    }

    public function units(int $productId): Collection
    {
        $this->products->admin($productId);

        return $this->inventory->units($productId);
    }

    public function addUnit(int $productId, string $serial): InventoryUnit
    {
        try {
            return DB::transaction(function () use ($productId, $serial): InventoryUnit {
                $product = $this->products->lock($productId);
                if ($product->rental_price === null) {
                    throw ValidationException::withMessages(['serial' => 'Hãy thiết lập giá thuê trước khi thêm thiết bị.']);
                }
                $unit = $this->inventory->createUnit($productId, $serial);
                $this->changeStock($product, 1, 'Thêm thiết bị '.$serial);

                return $unit;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['serial' => 'Mã thiết bị đã được sử dụng.']);
        }
    }

    public function holdForSale(Product $product, int $quantity, int $orderId): void
    {
        if ($product->rental_price === null && ! $this->inventory->hasUnits($product->id)) {
            return;
        }
        $units = $this->inventory->availableForSale($product->id, $quantity);
        if ($units->count() !== $quantity) {
            throw ValidationException::withMessages(['items' => 'Thiết bị đang có lịch thuê hoặc không sẵn sàng: '.$product->name]);
        }
        foreach ($units as $unit) {
            $this->inventory->updateUnit($unit, ['status' => 'sale_reserved', 'sale_order_id' => $orderId]);
        }
    }

    public function releaseSale(int $productId, int $orderId, bool $sold): void
    {
        $this->inventory->releaseSale($productId, $orderId, $sold);
    }
}
