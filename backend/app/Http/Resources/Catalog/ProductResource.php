<?php

namespace App\Http\Resources\Catalog;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $images = $this->images->map(fn ($image) => [
            'id' => $image->id,
            'url' => $image->url(),
            'card_url' => $image->url(card: true),
        ]);

        return [
            'id' => (string) $this->id,
            'sku' => $this->sku,
            'slug' => $this->slug,
            'title' => $this->name,
            'description' => $this->description,
            'category_id' => $this->category_id,
            'brand_id' => $this->brand_id,
            'brand' => $this->brand?->name,
            'collectionType' => $this->category?->collection_type ?? 'products',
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
            'img' => $this->imageUrl(),
            'detail_img' => $images->first()['url'] ?? $this->legacy_image_url,
            'images' => $images,
            'stock' => $this->when(
                $request->is('api/v1/admin/*') && ($request->user()?->can('catalog.manage') || $request->user()?->can('inventory.manage') === true),
                $this->stock,
            ),
            'low_stock_threshold' => $this->when(
                $request->is('api/v1/admin/*') && ($request->user()?->can('catalog.manage') || $request->user()?->can('inventory.manage') === true),
                $this->low_stock_threshold,
            ),
        ];
    }
}
