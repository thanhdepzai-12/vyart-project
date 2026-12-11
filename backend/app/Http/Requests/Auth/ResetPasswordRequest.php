<?php

namespace App\Http\Requests\Auth;

class ResetPasswordRequest extends EmailRequest
{
    public function rules(): array
    {
        return [
            'email' => $this->emailRules(),
            'token' => ['required', 'string', 'max:255'],
            'password' => $this->passwordRules(),
        ];
    }
}
