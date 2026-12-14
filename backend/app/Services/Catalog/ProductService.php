<?php

namespace App\Services\Catalog;

use App\Models\Product;
use App\Repositories\Catalog\InventoryRepository;
use App\Repositories\Catalog\ProductRepository;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ProductService
{
    public function __construct(
        private readonly ProductRepository $products,
        private readonly InventoryRepository $inventory,
        private readonly ProductImageStorage $images,
    ) {}

    public function index(array $filters, bool $admin = false): LengthAwarePaginator|CursorPaginator
    {
        return $this->products->paginate($filters, $admin);
    }

    /**
     * @param  list<string>|null  $selectedFields
     */
    public function show(string $key, ?string $type, ?array $selectedFields = null): Product
    {
        return $this->products->findPublic($key, $type, $selectedFields);
    }

    public function adminShow(int $id): Product
    {
        return $this->products->admin($id);
    }

    public function create(array $data, ?UploadedFile $image = null, ?int $actorId = null): Product
    {
        $initialStock = isset($data['stock']) ? max(0, (int) $data['stock']) : 0;
        $data['stock'] = $initialStock;

        if (empty($data['slug'])) {
            $data['slug'] = $this->generateUniqueSlug((string) ($data['name'] ?? ''));
        }
        if (empty($data['sku'])) {
            $data['sku'] = $this->generateUniqueSku((string) ($data['name'] ?? ''), (string) $data['slug']);
        }

        $keys = $image ? $this->images->store($image) : [];
        $created = false;
        try {
            $product = DB::transaction(function () use ($data, $keys, $initialStock, $actorId): Product {
                $product = $this->products->create($data);
                if ($initialStock > 0) {
                    $this->inventory->movement($product, $actorId, $initialStock, 'Tồn kho ban đầu khi tạo sản phẩm');
                }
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

    private function generateUniqueSlug(string $name): string
    {
        $base = Str::limit(Str::slug($name), 175, '');
        $base = trim($base, '-');
        if ($base === '') {
            $base = 'san-pham';
        }

        $candidate = $base;
        $suffix = 2;
        while (Product::withTrashed()->where('slug', $candidate)->exists()) {
            $candidate = $suffix <= 10
                ? $base.'-'.$suffix
                : $base.'-'.Str::lower(Str::random(6));
            $suffix++;
        }

        return $candidate;
    }

    private function generateUniqueSku(string $name, string $slug): string
    {
        $token = strtoupper(preg_replace('/[^a-zA-Z0-9]+/', '', $slug !== '' ? $slug : Str::ascii($name)) ?? '');
        $prefix = substr($token !== '' ? $token : 'SP', 0, 10);

        do {
            $candidate = 'VY-'.$prefix.'-'.strtoupper(Str::random(4));
        } while (Product::withTrashed()->where('sku', $candidate)->exists());

        return $candidate;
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
