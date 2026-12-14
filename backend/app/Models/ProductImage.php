<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['product_id', 'object_key', 'card_object_key', 'sort_order'])]
class ProductImage extends Model
{
    public function url(bool $card = false): ?string
    {
        $key = $card ? ($this->card_object_key ?: $this->object_key) : $this->object_key;
        if (! $key) {
            return null;
        }

        if (str_starts_with($key, 'local/products/webp/')) {
            return url('/api/v1/media/products/'.basename($key));
        }

        $base = rtrim((string) config('filesystems.disks.r2_public.url'), '/');

        return $base ? $base.'/'.$key : null;
    }
}
