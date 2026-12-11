<?php

namespace App\Http\Requests\Sales;

class AdminCheckoutRequest extends CheckoutRequest
{
    public function rules(): array
    {
        return parent::rules() + ['user_id' => ['required', 'integer', 'min:1']];
    }
}
