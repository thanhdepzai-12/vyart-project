<?php

namespace App\Http\Requests\Catalog;

use Illuminate\Foundation\Http\FormRequest;

class AddUnitRequest extends FormRequest
{
    public function rules(): array
    {
        return ['serial' => ['required', 'string', 'max:100']];
    }
}
