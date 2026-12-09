<?php

namespace App\Http\Resources\PhotoBooth;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FrameCategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'is_active' => (bool) $this->is_active,
            'sort_order' => (int) $this->sort_order,
            'frames_count' => $this->whenCounted('frames', fn () => (int) $this->frames_count),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
