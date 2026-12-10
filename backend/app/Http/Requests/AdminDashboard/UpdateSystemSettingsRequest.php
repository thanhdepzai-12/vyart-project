<?php

namespace App\Http\Requests\AdminDashboard;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSystemSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array', 'min:1'],
            'settings.*.key' => ['required', 'string', 'max:120', 'regex:/^[a-z0-9_.-]+$/i'],
            'settings.*.group' => ['nullable', 'string', 'max:60'],
            'settings.*.value' => ['nullable'],
            'settings.*.is_public' => ['nullable', 'boolean'],
        ];
    }
}
