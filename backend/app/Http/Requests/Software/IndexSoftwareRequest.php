<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class IndexSoftwareRequest extends FormRequest
{
    public function rules(): array
    {
        return ['slug' => ['sometimes', 'required', 'string', 'alpha_dash:ascii', 'max:255']];
    }
}
