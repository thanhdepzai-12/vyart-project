<?php

namespace App\Http\Requests\Rentals;

use Illuminate\Foundation\Http\FormRequest;

class MaintenanceRequest extends FormRequest
{
    public function rules(): array
    {
        return ['maintenance' => ['required', 'boolean']];
    }
}
