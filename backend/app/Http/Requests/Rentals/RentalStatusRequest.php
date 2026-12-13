<?php

namespace App\Http\Requests\Rentals;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RentalStatusRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(['confirmed', 'ready_for_pickup', 'renting', 'returned', 'completed', 'cancelled'])],
            'deposit_received' => ['sometimes', 'integer', 'between:0,1000000000000'],
            'deposit_refunded' => ['sometimes', 'integer', 'between:0,1000000000000'],
            'damage_fee' => ['sometimes', 'integer', 'between:0,1000000000000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
