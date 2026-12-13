<?php

namespace App\Repositories\Catalog;

use App\Models\Product;
use App\Models\ProductImage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

class ProductRepository
{
    public function paginate(array $filters, bool $admin = false): LengthAwarePaginator
    {
        $query = $this->query($admin);
        $mode = $filters['mode'] ?? ($admin ? 'all' : 'sale');
        if ($mode !== 'all') {
            $query->whereNotNull($mode === 'rent' ? 'rental_price' : 'sale_price');
        }
        if (! $admin && $mode === 'sale') {
            $query->where('stock', '>', 0);
        }
        if (! empty($filters['q'])) {
            $text = '%'.$filters['q'].'%';
            $query->where(fn (Builder $search) => $search->whereLike('name', $text)->orWhereLike('sku', $text));
        }
        foreach (['category_id', 'brand_id', 'is_featured'] as $key) {
            if (isset($filters[$key])) {
                $query->where($key, $filters[$key]);
            }
        }
        $priceColumn = $mode === 'rent' ? 'rental_price' : 'sale_price';
        if (isset($filters['min_price']) && $filters['min_price'] !== '') {
            $query->where($priceColumn, '>=', (int) $filters['min_price']);
        }
        if (isset($filters['max_price']) && $filters['max_price'] !== '') {
            $query->where($priceColumn, '<=', (int) $filters['max_price']);
        }
        if (! empty($filters['in_stock']) && filter_var($filters['in_stock'], FILTER_VALIDATE_BOOLEAN)) {
            $query->where('stock', '>', 0);
        }
        if (! empty($filters['on_sale']) && filter_var($filters['on_sale'], FILTER_VALIDATE_BOOLEAN)) {
            $query->whereNotNull('old_price')->whereColumn('old_price', '>', 'sale_price');
        }
        if ($admin && ! empty($filters['low_stock'])) {
            $query->whereColumn('stock', '<=', 'low_stock_threshold');
        }
        if (isset($filters['type'])) {
            $query->whereHas('category', fn (Builder $category) => $category->where('collection_type', $filters['type']));
        }
        [$column, $direction] = match ($filters['sort'] ?? 'latest') {
            'price-asc' => [$mode === 'rent' ? 'rental_price' : 'sale_price', 'asc'],
            'price-desc' => [$mode === 'rent' ? 'rental_price' : 'sale_price', 'desc'],
            'bestseller' => ['sold_count', 'desc'],
            default => ['id', 'desc'],
        };

        return $query->orderBy($column, $direction)->orderByDesc('id')
            ->paginate(perPage: (int) ($filters['per_page'] ?? 24), page: (int) ($filters['page'] ?? 1));
    }

    public function findPublic(string $key, ?string $legacyType): Product
    {
        if (ctype_digit($key) && strlen($key) <= 18) {
            $product = $this->query(false)->find((int) $key);
            if ($product !== null) {
                return $product;
            }
        }

        return $this->query(false)->where(function (Builder $query) use ($key, $legacyType): void {
            $query->where('slug', $key);
            if ($legacyType !== null) {
                $query->orWhere(fn (Builder $legacy) => $legacy->where('legacy_id', $key)->where('legacy_collection', $legacyType));
            }
        })->firstOrFail();
    }

    public function admin(int $id): Product
    {
        return $this->query(true)->findOrFail($id);
    }

    public function lock(int $id, bool $includeDeleted = false): Product
    {
        return Product::query()->withTrashed($includeDeleted)->lockForUpdate()->findOrFail($id);
    }

    public function create(array $data): Product
    {
        return $this->loaded(Product::query()->create($data)->refresh());
    }

    public function update(Product $product, array $data): Product
    {
        $product->fill($data)->save();

        return $product;
    }

    public function delete(Product $product): void
    {
        $product->delete();
    }

    public function addImage(Product $product, array $keys, bool $primary): ProductImage
    {
        return $product->images()->create($keys + [
            'sort_order' => $primary ? 0 : ((int) $product->images()->max('sort_order') + 1),
        ]);
    }

    public function loaded(Product $product): Product
    {
        return $product->load(['category', 'brand', 'images']);
    }

    private function query(bool $admin): Builder
    {
        $query = Product::query()->with(['category', 'brand', 'images']);
        if (! $admin) {
            $query->where('is_active', true)->whereHas('category', fn (Builder $category) => $category->where('is_active', true));
        }

        return $query;
    }
}
