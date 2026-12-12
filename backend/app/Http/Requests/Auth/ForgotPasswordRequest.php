<?php

namespace App\Http\Requests\Auth;

class ForgotPasswordRequest extends EmailRequest
{
    public function rules(): array
    {
        return ['email' => $this->emailRules()];
    }
}
