<?php

namespace App\Http\Resources\Catalog;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductResource extends JsonResource
{
    public const PUBLIC_FIELDS = [
        'id',
        'sku',
        'slug',
        'title',
        'description',
        'category_id',
        'brand_id',
        'brand',
        'collectionType',
        'currentPrice',
        'oldPrice',
        'rental_price',
        'rental_deposit',
        'condition',
        'isBestSeller',
        'isOutOfStock',
        'availableStock',
        'is_active',
        'purchases',
        'specifications',
        'img',
        'detail_img',
        'images',
    ];

    public const ADMIN_FIELDS = [
        'stock',
        'low_stock_threshold',
    ];

    /**
     * Parse and normalize a comma-separated ?fields= query parameter.
     *
     * @return list<string>|null
     */
    public static function parseFields(?string $raw, bool $allowAdmin = false): ?array
    {
        if ($raw === null || trim($raw) === '') {
            return null;
        }

        $allowed = $allowAdmin ? [...self::PUBLIC_FIELDS, ...self::ADMIN_FIELDS] : self::PUBLIC_FIELDS;
        $requested = array_values(array_unique(array_filter(
            array_map('trim', explode(',', $raw)),
            static fn (string $field): bool => $field !== '',
        )));

        if ($requested === []) {
            return null;
        }

        return array_values(array_intersect($requested, $allowed));
    }

    /**
     * Return any disallowed field names in a comma-separated ?fields= string.
     *
     * @return list<string>
     */
    public static function invalidFields(?string $raw, bool $allowAdmin = false): array
    {
        if ($raw === null || trim($raw) === '') {
            return [];
        }

        $allowed = $allowAdmin ? [...self::PUBLIC_FIELDS, ...self::ADMIN_FIELDS] : self::PUBLIC_FIELDS;
        $requested = array_values(array_unique(array_filter(
            array_map('trim', explode(',', $raw)),
            static fn (string $field): bool => $field !== '',
        )));

        return array_values(array_diff($requested, $allowed));
    }

    public function toArray(Request $request): array
    {
        $isAdminRoute = $request->is('api/v1/admin/*')
            && ($request->user()?->can('catalog.manage') || $request->user()?->can('inventory.manage') === true);

        $selected = self::parseFields(
            is_string($request->query('fields')) ? $request->query('fields') : null,
            allowAdmin: $isAdminRoute,
        );

        $wants = static fn (string $field): bool => $selected === null || in_array($field, $selected, true);

        $needsImages = $wants('images') || $wants('img') || $wants('detail_img');
        $images = $needsImages
            ? $this->images->map(fn ($image) => [
                'id' => $image->id,
                'url' => $image->url(),
                'card_url' => $image->url(card: true),
            ])
            : collect();

        $all = [
            'id' => (string) $this->id,
            'sku' => $this->sku,
            'slug' => $this->slug,
            'title' => $this->name,
            'description' => $this->description,
            'category_id' => $this->category_id,
            'brand_id' => $this->brand_id,
            'brand' => $wants('brand') ? $this->brand?->name : null,
            'collectionType' => $wants('collectionType') ? ($this->category?->collection_type ?? 'products') : null,
            'currentPrice' => $this->sale_price,
            'oldPrice' => $this->old_price,
            'rental_price' => $this->rental_price,
            'rental_deposit' => $this->rental_deposit,
            'condition' => $this->condition,
            'isBestSeller' => $this->is_featured,
            'isOutOfStock' => ! $this->is_active || $this->stock < 1 || $this->sale_price === null,
            'availableStock' => ($this->is_active && $this->sale_price !== null) ? max(0, (int) $this->stock) : 0,
            'is_active' => $this->is_active,
            'purchases' => $this->sold_count,
            'specifications' => $this->specifications,
            'img' => $wants('img') ? $this->imageUrl() : null,
            'detail_img' => $wants('detail_img') ? ($images->first()['url'] ?? $this->legacy_image_url) : null,
            'images' => $wants('images') ? $images : null,
            'stock' => $this->when($isAdminRoute, $this->stock),
            'low_stock_threshold' => $this->when($isAdminRoute, $this->low_stock_threshold),
        ];

        if ($selected === null) {
            return $all;
        }

        $filtered = [];
        foreach ($selected as $field) {
            if (array_key_exists($field, $all)) {
                $filtered[$field] = $all[$field];
            }
        }

        return $filtered;
    }
}
