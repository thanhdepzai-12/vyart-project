<?php

namespace App\Http\Requests\Software;

class VerifyDesktopPinRequest extends VerifyLicenseRequest
{
    public function rules(): array
    {
        return parent::rules() + ['pin' => ['required', 'string', 'regex:/^\d{4}$/D']];
    }
}
