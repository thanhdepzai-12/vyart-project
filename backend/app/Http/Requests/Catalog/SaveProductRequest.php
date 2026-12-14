<?php

namespace App\Http\Requests\Catalog;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveProductRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $specifications = $this->input('specifications');
        if ($this->hasFile('image') && is_string($specifications)) {
            $decoded = json_decode($specifications, true);
            if (is_array($decoded)) {
                $this->merge(['specifications' => $decoded]);
            }
        }

        foreach (['slug', 'sku'] as $field) {
            if ($this->has($field) && is_string($this->input($field)) && trim($this->input($field)) === '') {
                $this->merge([$field => null]);
            }
        }
    }

    public function rules(): array
    {
        $needed = $this->isMethod('PATCH') ? 'sometimes' : 'required';

        return [
            'name' => [$needed, 'string', 'max:255'],
            'slug' => ['sometimes', 'nullable', 'string', 'max:190', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
            'sku' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category_id' => [$needed, 'integer', 'exists:categories,id'],
            'brand_id' => ['nullable', 'integer', 'exists:brands,id'],
            'description' => ['nullable', 'string', 'max:10000'],
            'sale_price' => ['nullable', 'integer', 'between:0,1000000000000'],
            'old_price' => ['nullable', 'integer', 'between:0,1000000000000'],
            'rental_price' => ['nullable', 'integer', 'between:1,1000000000000'],
            'rental_deposit' => ['sometimes', 'integer', 'between:0,1000000000000'],
            'condition' => ['sometimes', Rule::in(['new', 'used'])],
            'is_active' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
            'stock' => $this->isMethod('POST') ? ['sometimes', 'integer', 'between:0,1000000'] : ['prohibited'],
            'low_stock_threshold' => ['sometimes', 'integer', 'between:0,1000000'],
            'specifications' => ['nullable', 'array', 'max:50'],
            'specifications.*' => ['string', 'max:500'],
            'image' => $this->isMethod('POST') ? ['sometimes', ...UploadProductImageRequest::IMAGE_RULES] : ['prohibited'],
        ];
    }
}
