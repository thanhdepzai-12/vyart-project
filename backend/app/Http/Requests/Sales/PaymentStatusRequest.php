<?php

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PaymentStatusRequest extends FormRequest
{
    public function rules(): array
    {
        return ['status' => ['required', Rule::in(['paid', 'failed', 'refunded'])]];
    }
}
