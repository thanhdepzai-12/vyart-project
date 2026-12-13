<?php

namespace App\Http\Requests\Payments;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SepayConfigurationRequest extends FormRequest
{
    public function rules(): array
    {
        if ($this->route('action') === 'send-email-code') {
            return [];
        }
        if ($this->route('action') === 'verify-email-code') {
            return ['code' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']];
        }
        $fields = ['password' => ['required', 'string', 'max:255']];
        if ($this->route('action') === 'propose') {
            return $fields + [
                'bank' => ['required', Rule::in(array_keys(config('sepay.banks')))],
                'account' => ['required', 'string', 'regex:/\A[0-9]{4,40}\z/'],
                'holder' => ['required', 'string', 'max:120'],
                'va_kind' => ['nullable', Rule::in(['account', 'tkp']), 'required_with:va'],
                'va' => ['nullable', 'string', 'regex:/\A[A-Za-z0-9]{1,40}\z/', 'required_with:va_kind'],
            ];
        }

        return $fields + [
            'version' => ['required', 'uuid'],
            'code' => $this->route('action') === 'approve' ? ['required', 'string', 'regex:/\A[0-9]{6}\z/'] : ['prohibited'],
            'selected_account' => $this->route('action') === 'activate' ? ['required', 'accepted'] : ['prohibited'],
            'confirm_revoke' => $this->route('action') === 'revoke' ? ['required', 'accepted'] : ['prohibited'],
        ];
    }
}
