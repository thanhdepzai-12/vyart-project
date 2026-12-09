<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class SavePlanRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $payload = [];
        if ($this->has('description')) {
            $description = trim((string) $this->input('description', ''));
            $payload['description'] = $description === '' ? null : $description;
        }
        if ($this->has('features') && is_array($this->input('features'))) {
            $payload['features'] = array_values(array_filter(
                array_map(static fn (mixed $item): string => trim((string) $item), $this->input('features')),
                static fn (string $item): bool => $item !== '',
            ));
        }
        if ($payload !== []) {
            $this->merge($payload);
        }
    }

    public function rules(): array
    {
        return [
            'plan_id' => ['nullable', 'integer', 'min:1'],
            'target_product_id' => ['nullable', 'integer', 'exists:software_products,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:500'],
            'kind' => ['required', 'in:free,trial,lifetime,monthly,yearly'],
            'price' => ['required', 'integer', 'between:0,1000000000000'],
            'duration_days' => ['nullable', 'integer', 'between:1,3660'],
            'device_limit' => ['required', 'integer', 'between:1,50'],
            'features' => ['nullable', 'array', 'max:20'],
            'features.*' => ['required', 'string', 'max:200'],
            'is_active' => ['required', 'boolean'],
        ];
    }
}
