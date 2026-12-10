<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class PublishReleaseRequest extends FormRequest
{
    public function rules(): array
    {
        return ['is_published' => ['required', 'boolean']];
    }
}
