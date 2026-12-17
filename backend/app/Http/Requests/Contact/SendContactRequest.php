<?php

namespace App\Http\Requests\Contact;

use Illuminate\Foundation\Http\FormRequest;

class SendContactRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'from_name' => ['required', 'string', 'min:2', 'max:120'],
            'reply_to' => ['required', 'email', 'max:190'],
            'phone_number' => ['required', 'string', 'regex:/^[0-9\s+()-]{9,20}$/'],
            'subject' => ['required', 'string', 'min:2', 'max:150'],
            'message' => ['required', 'string', 'min:3', 'max:4000'],
        ];
    }

    public function messages(): array
    {
        return [
            'from_name.required' => 'Vui lòng nhập họ và tên.',
            'from_name.min' => 'Họ và tên cần tối thiểu 2 ký tự.',
            'reply_to.required' => 'Vui lòng nhập địa chỉ email.',
            'reply_to.email' => 'Địa chỉ email không hợp lệ.',
            'phone_number.required' => 'Vui lòng nhập số điện thoại.',
            'phone_number.regex' => 'Số điện thoại không hợp lệ (9–20 ký tự số).',
            'subject.required' => 'Vui lòng chọn chủ đề liên hệ.',
            'message.required' => 'Vui lòng nhập nội dung tin nhắn.',
            'message.min' => 'Nội dung tin nhắn cần tối thiểu 3 ký tự.',
        ];
    }
}
