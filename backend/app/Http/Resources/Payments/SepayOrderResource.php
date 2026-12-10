<?php

namespace App\Http\Resources\Payments;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SepayOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'reference' => $this->code, 'label' => $this->label, 'kind' => $this->kind,
            'amount' => $this->amount, 'state' => $this->state === 'waiting' && $this->expires_at->isPast() ? 'expired' : $this->state,
            'expires_at' => $this->expires_at, 'created_at' => $this->created_at,
            'receipt_count' => $this->receipts_count, 'received_total' => (int) $this->receipts_sum_amount,
            'receipts' => $this->whenLoaded('receipts', fn () => $this->receipts->map(fn ($receipt) => $receipt->only([
                'transaction_id', 'amount', 'transferred_at', 'status', 'reference',
            ]))),
        ];
    }
}
