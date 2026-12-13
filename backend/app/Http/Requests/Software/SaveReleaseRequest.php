<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class SaveReleaseRequest extends FormRequest
{
    public function rules(): array
    {
        return ['version' => ['required', 'string', 'max:48'], 'platform' => ['required', 'in:windows,macos,linux'], 'notes' => ['nullable', 'string', 'max:10000'], 'is_public_free' => ['required', 'boolean'], 'is_published' => ['required', 'boolean'], 'installer' => ['required', 'file', 'mimes:zip,msi,exe,dmg,deb', 'max:204800']];
    }
}
