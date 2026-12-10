<?php

namespace App\Http\Resources\PhotoBooth;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SessionResource extends JsonResource
{
    public function __construct(
        mixed $resource,
        private readonly ?string $plainSessionToken = null,
    ) {
        parent::__construct($resource);
    }

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'frame_id' => $this->frame_id,
            'status' => $this->status,
            'frame_config_snapshot' => $this->frame_config_snapshot,
            'session_token' => $this->when($this->plainSessionToken !== null, $this->plainSessionToken),
            'created_at' => $this->created_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
        ];
    }
}
