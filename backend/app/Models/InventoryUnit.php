<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['product_id', 'serial', 'status', 'sale_order_id'])]
class InventoryUnit extends Model
{
    public function rentals(): HasMany
    {
        return $this->hasMany(RentalOrder::class, 'inventory_unit_id');
    }
}
