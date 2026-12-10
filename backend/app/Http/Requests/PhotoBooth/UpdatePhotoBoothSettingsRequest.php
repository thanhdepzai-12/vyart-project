<?php

namespace App\Http\Requests\PhotoBooth;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePhotoBoothSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'max_frame_size_mb' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'max_photo_size_mb' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'max_canvas_width' => ['sometimes', 'integer', 'min:600', 'max:8000'],
            'max_canvas_height' => ['sometimes', 'integer', 'min:600', 'max:8000'],
            'presigned_url_ttl_minutes' => ['sometimes', 'integer', 'min:1', 'max:60'],
            'default_countdown_seconds' => ['sometimes', 'integer', 'in:3,5,10'],
            'allow_guest_sessions' => ['sometimes', 'boolean'],
        ];
    }
}
