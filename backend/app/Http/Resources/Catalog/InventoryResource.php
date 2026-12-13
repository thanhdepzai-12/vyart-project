<?php

namespace App\Http\Resources\Catalog;

use App\Models\InventoryUnit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InventoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return $this->resource instanceof InventoryUnit
            ? ['id' => $this->id, 'serial' => $this->serial, 'status' => $this->status]
            : ['id' => $this->id, 'delta' => $this->delta, 'stock_after' => $this->stock_after,
                'reason' => $this->reason, 'actor_id' => $this->actor_id, 'created_at' => $this->created_at?->toISOString()];
    }
}
