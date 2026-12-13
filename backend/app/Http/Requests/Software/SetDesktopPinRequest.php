<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class SetDesktopPinRequest extends FormRequest
{
    public function rules(): array
    {
        return ['pin' => ['required', 'string', 'regex:/^\d{4}$/D', 'confirmed']];
    }
}
