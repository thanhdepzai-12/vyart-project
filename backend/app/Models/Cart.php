<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['user_id', 'items'])]
class Cart extends Model
{
    protected function casts(): array
    {
        return ['items' => 'array'];
    }
}
