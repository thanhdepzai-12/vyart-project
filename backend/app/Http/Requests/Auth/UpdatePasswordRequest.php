<?php

namespace App\Http\Requests\Auth;

class UpdatePasswordRequest extends EmailRequest
{
    public function rules(): array
    {
        return [
            'current_password' => ['nullable', 'string', 'max:255'],
            'password' => $this->passwordRules(),
        ];
    }
}
