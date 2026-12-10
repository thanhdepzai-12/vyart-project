<?php

namespace App\Services\Catalog;

use App\Models\Product;
use App\Repositories\Catalog\InventoryRepository;
use App\Repositories\Catalog\ProductRepository;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProductService
{
    public function __construct(
        private readonly ProductRepository $products,
        private readonly InventoryRepository $inventory,
        private readonly ProductImageStorage $images,
    ) {}

    public function index(array $filters, bool $admin = false): LengthAwarePaginator
    {
        return $this->products->paginate($filters, $admin);
    }

    public function show(string $key, ?string $type): Product
    {
        return $this->products->findPublic($key, $type);
    }

    public function adminShow(int $id): Product
    {
        return $this->products->admin($id);
    }

    public function create(array $data, ?UploadedFile $image = null): Product
    {
        $keys = $image ? $this->images->store($image) : [];
        $created = false;
        try {
            $product = DB::transaction(function () use ($data, $keys): Product {
                $product = $this->products->create($data);
                if ($keys) {
                    $this->products->addImage($product, $keys, true);
                    $product->load('images');
                }

                return $product;
            }, 3);
            $created = true;

            return $product;
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['sku' => 'Mã SKU hoặc slug đã tồn tại.']);
        } finally {
            if (! $created && $keys) {
                $this->images->remove($keys);
            }
        }
    }

    public function update(int $id, array $data): Product
    {
        try {
            return DB::transaction(function () use ($id, $data): Product {
                $product = $this->products->lock($id);
                if ($product->rental_price === null && isset($data['rental_price']) && $product->stock > 0
                    && ! $this->inventory->hasUnits($id)) {
                    throw ValidationException::withMessages(['rental_price' => 'Hãy xử lý tồn kho bán lẻ trước khi chuyển sang quản lý thiết bị theo serial.']);
                }

                return $this->products->loaded($this->products->update($product, $data));
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['sku' => 'Mã SKU hoặc slug đã tồn tại.']);
        }
    }

    public function delete(int $id): void
    {
        DB::transaction(fn () => $this->products->delete($this->products->lock($id)), 3);
    }

    public function upload(int $id, UploadedFile $file, bool $primary): Product
    {
        $this->products->admin($id);
        $keys = $this->images->store($file);
        try {
            return DB::transaction(function () use ($id, $keys, $primary): Product {
                $product = $this->products->lock($id);
                $this->products->addImage($product, $keys, $primary);

                return $this->products->loaded($product);
            }, 3);
        } catch (\Throwable $error) {
            $this->images->remove($keys);
            throw $error;
        }
    }
}
