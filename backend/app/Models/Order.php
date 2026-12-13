<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['user_id', 'checkout_key', 'checkout_fingerprint', 'code', 'status', 'total_amount', 'discount_code', 'discount_amount', 'customer_info', 'hold_expires_at'])]
class Order extends Model
{
    protected function casts(): array
    {
        return ['total_amount' => 'integer', 'discount_amount' => 'integer', 'customer_info' => 'array', 'hold_expires_at' => 'datetime'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function payment(): HasOne
    {
        return $this->hasOne(Payment::class);
    }

    public function sepayIntent(): HasOne
    {
        return $this->hasOne(SepayIntent::class, 'source')->where('scope_id', 'platform')->where('kind', 'sale');
    }
}
