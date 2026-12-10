<?php

namespace App\Models;

use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['category_id', 'brand_id', 'name', 'slug', 'sku', 'description', 'sale_price', 'old_price', 'rental_price', 'rental_deposit', 'condition', 'is_active', 'is_featured', 'stock', 'sold_count', 'low_stock_threshold', 'specifications', 'legacy_id', 'legacy_collection', 'legacy_image_url'])]
class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return ['sale_price' => 'integer', 'old_price' => 'integer', 'rental_price' => 'integer', 'rental_deposit' => 'integer',
            'stock' => 'integer', 'sold_count' => 'integer', 'low_stock_threshold' => 'integer',
            'is_active' => 'boolean', 'is_featured' => 'boolean', 'specifications' => 'array'];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class)->orderBy('sort_order')->orderByDesc('id');
    }

    public function imageUrl(): ?string
    {
        return $this->images->first()?->url(card: true) ?? $this->legacy_image_url;
    }
}
