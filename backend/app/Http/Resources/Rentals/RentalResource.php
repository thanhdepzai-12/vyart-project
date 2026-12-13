<?php

namespace App\Http\Resources\Rentals;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RentalResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'code' => $this->code, 'product' => $this->product_name,
            'starts_at' => $this->starts_at->toISOString(), 'ends_at' => $this->ends_at->toISOString(),
            'status' => $this->status === 'pending' && $this->hold_expires_at->isPast() ? 'expired' : $this->status,
            'hold_expires_at' => $this->hold_expires_at->toISOString(),
            'daily_rate' => $this->daily_rate, 'rental_amount' => $this->rental_amount,
            'rent_paid_at' => $this->rent_paid_at?->toISOString(),
            'deposit_amount' => $this->deposit_amount, 'deposit_received' => $this->deposit_received,
            'deposit_refunded' => $this->deposit_refunded, 'late_fee' => $this->late_fee, 'damage_fee' => $this->damage_fee,
            'serial' => $this->when($request->user()?->can('rentals.manage'), $this->unit->serial),
            'history' => $this->events->map(fn ($event) => ['type' => $event->type, 'notes' => $event->notes, 'at' => $event->created_at?->toISOString()]),
        ];
    }
}
