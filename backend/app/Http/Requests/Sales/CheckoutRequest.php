<?php

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CheckoutRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge(['checkout_key' => $this->header('Idempotency-Key')]);
    }

    public function rules(): array
    {
        return [
            'checkout_key' => ['required', 'uuid'],
            'method' => ['required', Rule::in(['cod', 'bank_transfer'])],
            'items' => ['required', 'array', 'list', 'max:50'],
            'items.*' => ['required', 'array:product_id,quantity,expected_price'],
            'items.*.product_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'between:1,99'],
            'items.*.expected_price' => ['required', 'integer', 'min:0'],
            'shipping_address_id' => ['sometimes', 'integer', 'min:1'],
            'discount_code' => ['nullable', 'string', 'max:40', 'regex:/\A[A-Za-z0-9_-]+\z/'],
            'customer_info' => ['required_without:shipping_address_id', 'array:fullName,phone,address,note'],
            'customer_info.fullName' => ['required_without:shipping_address_id', 'string', 'max:255'],
            'customer_info.phone' => ['required_without:shipping_address_id', 'string', 'max:35'],
            'customer_info.address' => ['required_without:shipping_address_id', 'string', 'max:500'],
            'customer_info.note' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
