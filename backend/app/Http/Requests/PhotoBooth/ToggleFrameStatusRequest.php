<?php

namespace App\Http\Requests\PhotoBooth;

use Illuminate\Foundation\Http\FormRequest;

class ToggleFrameStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'is_active' => ['required', 'boolean'],
        ];
    }
}
