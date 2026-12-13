<?php

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;

class CheckoutDiscountRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'discount_code' => ['required', 'string', 'max:40', 'regex:/\A[A-Za-z0-9_-]+\z/'],
            'subtotal' => ['required', 'integer', 'between:1,1000000000000000'],
        ];
    }
}
