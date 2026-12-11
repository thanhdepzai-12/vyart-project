<?php

namespace App\Http\Requests\Auth;

class VerifyPasswordResetCodeRequest extends EmailRequest
{
    public function rules(): array
    {
        return [
            'email' => $this->emailRules(),
            'code' => ['required', 'string', 'regex:/\A[0-9]{6}\z/'],
        ];
    }

    public function messages(): array
    {
        return ['code.required' => 'Nhập mã xác minh.', 'code.regex' => 'Mã xác minh gồm đúng 6 chữ số.'];
    }
}
