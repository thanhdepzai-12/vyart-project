<?php

namespace App\Http\Requests\Catalog;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexProductsRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
            'q' => ['nullable', 'string', 'max:100'],
            'type' => ['sometimes', Rule::in(['products', 'accessories'])],
            'mode' => ['sometimes', Rule::in(['sale', 'rent', 'all'])],
            'sort' => ['sometimes', Rule::in(['latest', 'price-asc', 'price-desc', 'bestseller'])],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'brand_id' => ['sometimes', 'integer', 'min:1'],
            'min_price' => ['sometimes', 'integer', 'min:0'],
            'max_price' => ['sometimes', 'integer', 'min:0'],
            'in_stock' => ['sometimes', 'boolean'],
            'on_sale' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
            'low_stock' => ['sometimes', 'boolean'],
        ];
    }
}
