<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class PurchaseSoftwareRequest extends FormRequest
{
    public function rules(): array
    {
        return ['plan_id' => ['required', 'integer', 'min:1'], 'checkout_key' => ['nullable', 'uuid']];
    }
}
