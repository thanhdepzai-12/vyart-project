<?php

namespace App\Http\Requests\Software;

use Illuminate\Foundation\Http\FormRequest;

class SavePlanRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $payload = [];
        if (is_string($this->input('description'))) {
            $description = trim($this->input('description'));
            $payload['description'] = $description === '' ? null : $description;
        }
        if ($this->has('features') && is_array($this->input('features'))) {
            $payload['features'] = array_values(array_filter(
                array_map(static fn (mixed $item): mixed => is_string($item) ? trim($item) : $item, $this->input('features')),
                static fn (mixed $item): bool => $item !== '' && $item !== null,
            ));
        }
        if ($this->has('duration_days')) {
            $rawDuration = $this->input('duration_days');
            if ($rawDuration === '' || $rawDuration === null || (is_numeric($rawDuration) && (int) $rawDuration === 0)) {
                $payload['duration_days'] = null;
            }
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
            'duration_days' => ['nullable', 'integer', 'between:0,3660'],
            'features' => ['nullable', 'array', 'max:20'],
            'features.*' => ['required', 'string', 'max:200'],
            'is_active' => ['required', 'boolean'],
            'allow_photo_storage' => ['nullable', 'boolean'],
        ];
    }
}
