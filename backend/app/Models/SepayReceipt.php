<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SepayReceipt extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'transferred_at' => 'datetime'];
    }
}
