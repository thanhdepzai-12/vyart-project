<?php

namespace App\Http\Resources\PhotoBooth;

use App\Services\PhotoBooth\PhotoBoothStorageService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PhotoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $storage = app(PhotoBoothStorageService::class);
        $ttl = (int) config('photobooth.limits.presigned_url_ttl_minutes', 15);
        $snapshot = $this->relationLoaded('session') ? $this->session?->frame_config_snapshot : null;
        $thumbnail = $storage->resultThumbnailKey($this->object_key);

        return [
            'id' => $this->id,
            'session_id' => $this->session_id,
            'frame_name' => is_array($snapshot) ? ($snapshot['name'] ?? null) : null,
            'mime_type' => $this->mime_type,
            'file_size' => (int) $this->file_size,
            'width' => (int) $this->width,
            'height' => (int) $this->height,
            'preview_url' => $storage->temporaryPrivateUrl($this->object_key, $ttl),
            'thumbnail_url' => $thumbnail ? $storage->temporaryPrivateUrl($thumbnail, $ttl) : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
