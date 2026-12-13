<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['order_id', 'product_id', 'title', 'collection_type', 'image_url', 'unit_price', 'quantity'])]
class OrderItem extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['unit_price' => 'integer', 'quantity' => 'integer'];
    }
}
