<?php

namespace App\Http\Resources\PhotoBooth;

use App\Services\PhotoBooth\PhotoBoothStorageService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FrameResource extends JsonResource
{
    public function __construct(
        mixed $resource,
        private readonly bool $transparencyWarning = false,
    ) {
        parent::__construct($resource);
    }

    public function toArray(Request $request): array
    {
        $storage = app(PhotoBoothStorageService::class);
        $version = $this->updated_at?->timestamp;
        $frameUrl = $storage->publicUrl($this->frame_object_key);
        $thumbUrl = $storage->publicUrl($this->thumbnail_object_key ?: $this->frame_object_key);
        if ($version) {
            if ($frameUrl) {
                $frameUrl .= (str_contains($frameUrl, '?') ? '&' : '?').'v='.$version;
            }
            if ($thumbUrl) {
                $thumbUrl .= (str_contains($thumbUrl, '?') ? '&' : '?').'v='.$version;
            }
        }

        return [
            'id' => $this->id,
            'category_id' => $this->category_id,
            'category' => new FrameCategoryResource($this->whenLoaded('category')),
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'frame_object_key' => $this->frame_object_key,
            'thumbnail_object_key' => $this->thumbnail_object_key,
            'frame_url' => $frameUrl,
            'thumbnail_url' => $thumbUrl,
            'canvas_width' => (int) $this->canvas_width,
            'canvas_height' => (int) $this->canvas_height,
            'photo_count' => (int) $this->photo_count,
            'layout_config' => $this->layout_config,
            'is_featured' => (bool) $this->is_featured,
            'is_active' => (bool) $this->is_active,
            'sort_order' => (int) $this->sort_order,
            'sessions_count' => $this->whenCounted('sessions', fn () => (int) $this->sessions_count),
            'transparency_warning' => $this->when($this->transparencyWarning, true),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
