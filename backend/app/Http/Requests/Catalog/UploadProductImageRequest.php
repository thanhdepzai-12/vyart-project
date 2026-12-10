<?php

namespace App\Http\Requests\Catalog;

use Illuminate\Foundation\Http\FormRequest;

class UploadProductImageRequest extends FormRequest
{
    public const IMAGE_RULES = ['image', 'mimes:jpg,jpeg,png,webp', 'max:8192', 'dimensions:max_width=6000,max_height=6000'];

    public function rules(): array
    {
        return ['image' => ['required', ...self::IMAGE_RULES],
            'primary' => ['sometimes', 'boolean']];
    }
}
