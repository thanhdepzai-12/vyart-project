<?php

namespace App\Http\Requests\Catalog;

use App\Http\Resources\Catalog\ProductResource;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexProductsRequest extends FormRequest
{
    public function rules(): array
    {
        $allowAdminFields = $this->is('api/v1/admin/*');

        return [
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
            'pagination' => ['sometimes', Rule::in(['offset', 'cursor'])],
            'cursor' => ['sometimes', 'nullable', 'string', 'max:255'],
            'fields' => [
                'sometimes',
                'nullable',
                'string',
                'max:400',
                function (string $attribute, mixed $value, \Closure $fail) use ($allowAdminFields): void {
                    if (! is_string($value) || trim($value) === '') {
                        return;
                    }
                    $invalid = ProductResource::invalidFields($value, allowAdmin: $allowAdminFields);
                    if ($invalid !== []) {
                        $fail('Trường không hợp lệ: '.implode(', ', $invalid));
                    }
                },
            ],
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
