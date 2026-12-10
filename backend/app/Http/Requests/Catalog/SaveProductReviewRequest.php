<?php

namespace App\Http\Requests\Catalog;

use Illuminate\Foundation\Http\FormRequest;

class SaveProductReviewRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'rating' => ['required', 'integer', 'between:1,5'],
            'comment' => ['nullable', 'string', 'max:1500'],
        ];
    }

    public function messages(): array
    {
        return [
            'rating.*' => 'Hãy chọn từ 1 đến 5 sao.',
            'comment.string' => 'Nhận xét phải là văn bản.',
            'comment.max' => 'Nhận xét chỉ được dài tối đa 1.500 ký tự.',
        ];
    }
}
