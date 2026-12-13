<?php

namespace App\Http\Requests\PhotoBooth;

use App\Services\PhotoBooth\PhotoBoothSettingService;
use Illuminate\Foundation\Http\FormRequest;

class SaveSessionPhotoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKb = (int) (app(PhotoBoothSettingService::class)->getLimits()['max_photo_size_mb'] ?? 15) * 1024;

        return [
            'photo' => ['required', 'file', 'mimetypes:image/png,image/jpeg', "max:{$maxKb}"],
            'session_token' => ['nullable', 'string', 'max:128'],
        ];
    }
}
