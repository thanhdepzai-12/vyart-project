<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'product_id', 'inventory_unit_id', 'code', 'product_name', 'starts_at', 'ends_at', 'hold_expires_at',
    'status', 'daily_rate', 'rental_amount', 'deposit_amount', 'deposit_received', 'deposit_refunded', 'late_fee', 'damage_fee', 'returned_at', 'rent_paid_at', 'rent_paid_by'])]
class RentalOrder extends Model
{
    protected function casts(): array
    {
        return [
            'starts_at' => 'immutable_datetime', 'ends_at' => 'immutable_datetime', 'hold_expires_at' => 'immutable_datetime',
            'returned_at' => 'immutable_datetime', 'daily_rate' => 'integer', 'rental_amount' => 'integer',
            'deposit_amount' => 'integer', 'deposit_received' => 'integer', 'deposit_refunded' => 'integer',
            'late_fee' => 'integer', 'damage_fee' => 'integer',
            'rent_paid_at' => 'immutable_datetime',
        ];
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(InventoryUnit::class, 'inventory_unit_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(RentalEvent::class)->latest('id');
    }

    public function scopeBlocksInventory(Builder $query): Builder
    {
        return $query->where(function (Builder $active): void {
            $active->whereIn('status', ['confirmed', 'ready_for_pickup', 'renting'])
                ->orWhere(fn (Builder $pending) => $pending->where('status', 'pending')->where('hold_expires_at', '>', now()));
        });
    }
}
