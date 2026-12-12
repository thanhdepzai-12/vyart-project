<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

abstract class EmailRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
    }

    protected function emailRules(): array
    {
        return ['required', 'string', 'email', 'max:255'];
    }

    protected function passwordRules(): array
    {
        return [
            'bail', 'required', 'string', 'min:8', 'confirmed',
            static function (string $attribute, string $value, \Closure $fail): void {
                if (strlen($value) > 72 || str_contains($value, "\0")) {
                    $fail('Mật khẩu có ký tự không hợp lệ hoặc vượt 72 byte.');
                }
            },
        ];
    }
}
