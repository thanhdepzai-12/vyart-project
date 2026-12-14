<?php

namespace App\Repositories\Catalog;

use App\Http\Resources\Catalog\ProductResource;
use App\Models\Product;
use App\Models\ProductImage;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ProductRepository
{
    public function paginate(array $filters, bool $admin = false): LengthAwarePaginator|CursorPaginator
    {
        $selectedFields = ProductResource::parseFields(
            isset($filters['fields']) && is_string($filters['fields']) ? $filters['fields'] : null,
            allowAdmin: $admin,
        );

        $mode = $filters['mode'] ?? ($admin ? 'all' : 'sale');
        [$column, $direction] = match ($filters['sort'] ?? 'latest') {
            'price-asc' => [$mode === 'rent' ? 'rental_price' : 'sale_price', 'asc'],
            'price-desc' => [$mode === 'rent' ? 'rental_price' : 'sale_price', 'desc'],
            'bestseller' => ['sold_count', 'desc'],
            default => ['id', 'desc'],
        };

        $query = $this->query($admin, $selectedFields, $column);
        if ($mode !== 'all') {
            $query->whereNotNull($mode === 'rent' ? 'rental_price' : 'sale_price');
        }
        if (! $admin && $mode === 'sale') {
            $query->where('stock', '>', 0);
        }
        if (! empty($filters['q'])) {
            $this->applySearch($query, trim((string) $filters['q']));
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

        if ($column === 'id') {
            $query->orderBy('products.id', $direction);
        } else {
            $query->orderBy('products.'.$column, $direction)->orderByDesc('products.id');
        }

        $perPage = (int) ($filters['per_page'] ?? 24);
        $useCursor = ($filters['pagination'] ?? null) === 'cursor' || array_key_exists('cursor', $filters);
        if ($useCursor) {
            return $query->cursorPaginate(
                perPage: $perPage,
                cursorName: 'cursor',
                cursor: isset($filters['cursor']) && is_string($filters['cursor']) && $filters['cursor'] !== ''
                    ? $filters['cursor']
                    : null,
            );
        }

        return $query->paginate(perPage: $perPage, page: (int) ($filters['page'] ?? 1));
    }

    public function findPublic(string $key, ?string $legacyType, ?array $selectedFields = null): Product
    {
        if (ctype_digit($key) && strlen($key) <= 18) {
            $product = $this->query(false, $selectedFields)->find((int) $key);
            if ($product !== null) {
                return $product;
            }
        }

        return $this->query(false, $selectedFields)->where(function (Builder $query) use ($key, $legacyType): void {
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

    private function applySearch(Builder $query, string $term): void
    {
        $driver = DB::getDriverName();
        $booleanQuery = $this->buildFullTextBooleanQuery($term);

        if (in_array($driver, ['mysql', 'mariadb'], true) && $booleanQuery !== null) {
            $query->whereRaw(
                'MATCH(products.name, products.slug, products.sku, products.description) AGAINST(? IN BOOLEAN MODE)',
                [$booleanQuery],
            );

            return;
        }

        $likeText = '%'.$term.'%';
        $slugNeedle = Str::slug($term);
        $query->where(function (Builder $search) use ($likeText, $slugNeedle): void {
            $search->whereLike('name', $likeText)
                ->orWhereLike('sku', $likeText)
                ->orWhereLike('description', $likeText);
            if ($slugNeedle !== '') {
                $search->orWhereLike('slug', '%'.$slugNeedle.'%');
            }
        });
    }

    /**
     * Build a safe MySQL/MariaDB InnoDB FULLTEXT boolean query when all tokens
     * are >= 3 chars (matching innodb_ft_min_token_size). Returns null to fall back
     * to LIKE for very short model tokens (e.g. "A7", "V1", "RF").
     */
    private function buildFullTextBooleanQuery(string $term): ?string
    {
        $cleaned = preg_replace('/[+\-><()~*"@]+/u', ' ', $term) ?? '';
        $parts = preg_split('/\s+/u', trim($cleaned), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if ($parts === []) {
            return null;
        }

        $tokens = [];
        foreach ($parts as $part) {
            if (mb_strlen($part) < 3) {
                return null;
            }
            $tokens[] = '+'.$part.'*';
        }

        return implode(' ', $tokens);
    }

    /**
     * @param  list<string>|null  $selectedFields
     */
    private function query(bool $admin, ?array $selectedFields = null, ?string $sortColumn = null): Builder
    {
        $relations = ['category', 'brand', 'images'];
        $columns = null;

        if ($selectedFields !== null) {
            $fieldSet = array_flip($selectedFields);
            $relations = [];
            if (isset($fieldSet['collectionType'])) {
                $relations[] = 'category:id,collection_type';
            }
            if (isset($fieldSet['brand'])) {
                $relations[] = 'brand:id,name';
            }
            if (isset($fieldSet['img']) || isset($fieldSet['detail_img']) || isset($fieldSet['images'])) {
                $relations[] = 'images';
            }

            $colSet = ['id' => true];
            if ($sortColumn !== null && $sortColumn !== 'id') {
                $colSet[$sortColumn] = true;
            }

            $fieldColumnMap = [
                'sku' => ['sku'],
                'slug' => ['slug'],
                'title' => ['name'],
                'description' => ['description'],
                'category_id' => ['category_id'],
                'brand_id' => ['brand_id'],
                'brand' => ['brand_id'],
                'collectionType' => ['category_id'],
                'currentPrice' => ['sale_price'],
                'oldPrice' => ['old_price'],
                'rental_price' => ['rental_price'],
                'rental_deposit' => ['rental_deposit'],
                'condition' => ['condition'],
                'isBestSeller' => ['is_featured'],
                'isOutOfStock' => ['is_active', 'stock', 'sale_price'],
                'availableStock' => ['is_active', 'stock', 'sale_price'],
                'is_active' => ['is_active'],
                'purchases' => ['sold_count'],
                'specifications' => ['specifications'],
                'img' => ['legacy_image_url'],
                'detail_img' => ['legacy_image_url'],
                'stock' => ['stock'],
                'low_stock_threshold' => ['low_stock_threshold'],
            ];

            foreach ($selectedFields as $field) {
                foreach ($fieldColumnMap[$field] ?? [] as $col) {
                    $colSet[$col] = true;
                }
            }

            $columns = array_map(static fn (string $col): string => 'products.'.$col, array_keys($colSet));
        }

        $query = Product::query();
        if ($columns !== null) {
            $query->select($columns);
        }
        if ($relations !== []) {
            $query->with($relations);
        }
        if (! $admin) {
            $query->where('is_active', true)->whereHas('category', fn (Builder $category) => $category->where('is_active', true));
        }

        return $query;
    }
}
