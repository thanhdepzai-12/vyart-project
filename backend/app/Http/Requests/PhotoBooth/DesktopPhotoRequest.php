<?php

namespace App\Http\Requests\PhotoBooth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Request;

class DesktopPhotoRequest extends FormRequest
{
    public function usesLocalGallery(): bool
    {
        return self::allowsLocalGallery($this);
    }

    public static function allowsLocalGallery(Request $request): bool
    {
        return app()->isLocal() && config('photobooth.desktop_local_gallery')
            && in_array($request->getHost(), ['localhost', '127.0.0.1', '[::1]', '::1'], true)
            && in_array($request->ip(), ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true);
    }

    public function validationData(): array
    {
        return [...parent::validationData(), 'license_key' => $this->bearerToken(), 'device' => $this->header('X-MYFCam-Device')];
    }

    public function rules(): array
    {
        return [
            'license_key' => ['required', 'string', 'regex:/^MFC-[a-f0-9]{48}$/'],
            'device' => ['required', 'string', 'min:8', 'max:255'],
            ...($this->isMethod('POST') ? [
                'upload_id' => ['required', 'uuid'],
                'photo' => ['required', 'image', 'mimetypes:image/png,image/jpeg', 'max:15360', 'dimensions:max_width=4000,max_height=6000'],
            ] : [
                'date' => ['nullable', 'date_format:Y-m-d'],
                'page' => ['nullable', 'integer', 'min:1'],
                'format' => ['sometimes', 'in:png,jpeg'],
            ]),
        ];
    }
}
