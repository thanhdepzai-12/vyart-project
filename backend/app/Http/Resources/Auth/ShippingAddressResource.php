<?php

namespace App\Http\Resources\Auth;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ShippingAddressResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'full_name' => $this->full_name,
            'phone' => $this->phone,
            'address' => $this->resource->formatted(),
            'is_default' => $this->is_default,
        ];
    }

    public function withResponse(Request $request, $response): void
    {
        $response->headers->set('Cache-Control', 'private, no-store');
    }
}
