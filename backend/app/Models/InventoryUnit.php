<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['product_id', 'serial', 'status', 'sale_order_id'])]
class InventoryUnit extends Model {}
