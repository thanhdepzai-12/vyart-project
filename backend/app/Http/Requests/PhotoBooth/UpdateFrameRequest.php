<?php

namespace App\Http\Requests\PhotoBooth;

use App\Services\PhotoBooth\PhotoBoothSettingService;
use Illuminate\Foundation\Http\FormRequest;

class UpdateFrameRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKb = (int) (app(PhotoBoothSettingService::class)->getLimits()['max_frame_size_mb'] ?? 10) * 1024;

        return [
            'category_id' => ['sometimes', 'integer', 'exists:photobooth_frame_categories,id'],
            'name' => ['sometimes', 'string', 'max:160'],
            'slug' => ['nullable', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:2000'],
            'frame_file' => ['nullable', 'file', 'mimetypes:image/png', "max:{$maxKb}"],
            'thumbnail_file' => ['nullable', 'file', 'mimetypes:image/png,image/jpeg,image/webp', "max:{$maxKb}"],
            'layout_config' => ['sometimes'],
            'is_featured' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:99999'],
        ];
    }
}
