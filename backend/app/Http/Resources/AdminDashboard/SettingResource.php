<?php

namespace App\Http\Resources\AdminDashboard;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SettingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'group' => $this->group,
            'key' => $this->key,
            'value' => $this->value,
            'is_public' => (bool) $this->is_public,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
