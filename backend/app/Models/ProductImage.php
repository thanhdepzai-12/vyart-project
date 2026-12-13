<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['product_id', 'object_key', 'card_object_key', 'sort_order'])]
class ProductImage extends Model
{
    public function url(bool $card = false): ?string
    {
        $base = rtrim((string) config('filesystems.disks.r2_public.url'), '/');
        $key = $card ? ($this->card_object_key ?: $this->object_key) : $this->object_key;

        return $base ? $base.'/'.$key : null;
    }
}
