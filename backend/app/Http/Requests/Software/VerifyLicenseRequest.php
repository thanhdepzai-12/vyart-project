<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class VerifyLicenseRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'key' => ['required', 'string', 'regex:/^MFC-[a-f0-9]{48}$/'],
            'device' => ['required', 'string', 'min:8', 'max:255'],
            'workspace' => ['sometimes', 'string', 'regex:/^[a-f0-9]{24}$/'],
        ];
    }
}
