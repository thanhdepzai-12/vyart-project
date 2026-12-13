<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SepayIntent extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['recipient' => 'array', 'amount' => 'integer', 'expires_at' => 'datetime', 'retry_at' => 'datetime'];
    }

    public function receipts(): HasMany
    {
        return $this->hasMany(SepayReceipt::class, 'intent_id');
    }
}
