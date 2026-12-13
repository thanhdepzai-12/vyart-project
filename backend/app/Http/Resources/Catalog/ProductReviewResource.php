<?php

namespace App\Http\Resources\Catalog;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductReviewResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'author' => trim($this->author?->name ?? '') ?: 'Khách hàng',
            'rating' => $this->rating,
            'comment' => $this->comment,
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
