<?php

namespace App\Http\Resources\Sales;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'code' => $this->code,
            'userId' => (string) $this->user_id,
            'status' => $this->status,
            'totalAmount' => $this->total_amount,
            'discountCode' => $this->discount_code,
            'discountAmount' => $this->discount_amount,
            'customerInfo' => $this->customer_info,
            'createdAt' => $this->created_at?->toISOString(),
            'hold_expires_at' => $this->hold_expires_at?->toISOString(),
            'items' => $this->items->map(fn ($item) => [
                'id' => (string) $item->product_id, 'title' => $item->title, 'currentPrice' => $item->unit_price,
                'qty' => $item->quantity, 'img' => $item->image_url, 'collectionType' => $item->collection_type,
            ]),
            'payment' => [
                'method' => $this->payment->method, 'status' => $this->payment->status,
                'sepay' => $this->whenHas('sepay_intent_exists'),
                'amount' => $this->payment->amount, 'verified_at' => $this->payment->verified_at?->toISOString(),
                'proofs' => $this->payment->proofs->map(fn ($proof) => [
                    'id' => $proof->id, 'created_at' => $proof->created_at?->toISOString(),
                ]),
            ],
        ];
    }
}
