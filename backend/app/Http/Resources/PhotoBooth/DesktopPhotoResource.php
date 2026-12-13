<?php

namespace App\Http\Resources\PhotoBooth;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DesktopPhotoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'filename' => basename($this->object_key),
            'date' => $this->photo_date,
            'size' => $this->file_size,
            'created_at' => $this->created_at->toISOString(),
            'url' => $this->temporary_url,
            'share_url' => $this->whenHas('share_url'),
            'newly_saved' => $this->whenHas('newly_saved'),
            'local_gallery' => $this->local_gallery,
        ];
    }
}
