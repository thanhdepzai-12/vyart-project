<?php

namespace App\Http\Requests\Auth;

class LoginRequest extends EmailRequest
{
    public function rules(): array
    {
        return ['email' => $this->emailRules(), 'password' => ['required', 'string', 'max:255']];
    }
}
