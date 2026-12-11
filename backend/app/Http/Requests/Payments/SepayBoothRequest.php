<?php

namespace App\Http\Requests\Payments;

use Illuminate\Foundation\Http\FormRequest;

class SepayBoothRequest extends FormRequest
{
    public function authorize(): bool
    {
        $secret = config('sepay.booth_bridge_secret');
        $token = $this->bearerToken();

        return config('sepay.enabled') && is_string($secret) && strlen($secret) >= 32 && is_string($token) && hash_equals($secret, $token);
    }

    public function rules(): array
    {
        return [
            'workspace' => ['required', 'string', 'regex:/\A[a-f0-9]{24}\z/'],
            'license_key' => ['required', 'string', 'max:80'],
            'order' => ['required', 'string', 'regex:/\APB[A-Z0-9]{12}\z/'],
            'label' => ['required_if:operation,create', 'string', 'max:140'],
            'amount' => ['required_if:operation,create', 'integer', 'min:1000', 'max:100000000'],
            'operation' => ['required', 'in:create,view,cancel'],
        ];
    }
}
