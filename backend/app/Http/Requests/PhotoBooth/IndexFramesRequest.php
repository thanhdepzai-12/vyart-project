<?php

namespace App\Http\Requests\PhotoBooth;

use Illuminate\Foundation\Http\FormRequest;

class IndexFramesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'category' => ['nullable', 'string', 'max:140'],
            'category_id' => ['nullable', 'integer', 'min:1'],
            'featured' => ['nullable', 'boolean'],
            'is_featured' => ['nullable'],
            'is_active' => ['nullable'],
            'photo_count' => ['nullable', 'integer', 'min:1', 'max:16'],
            'layout' => ['nullable', 'in:4-cut,grid-2x2,2-cut'],
            'search' => ['nullable', 'string', 'max:120'],
            'sort_by' => ['nullable', 'in:sort_order,created_at,name,sessions_count'],
            'sort_dir' => ['nullable', 'in:asc,desc'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ];
    }
}
