<?php

namespace App\Http\Requests\PhotoBooth;

use Illuminate\Foundation\Http\FormRequest;

class CompleteSessionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'session_token' => ['nullable', 'string', 'max:128'],
        ];
    }
}
