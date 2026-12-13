<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class SaveSoftwareRequest extends FormRequest
{
    public function rules(): array
    {
        return ['name' => ['required', 'string', 'max:255'], 'slug' => ['required', 'alpha_dash:ascii', 'max:120'], 'description' => ['nullable', 'string', 'max:10000'], 'is_active' => ['required', 'boolean']];
    }
}
