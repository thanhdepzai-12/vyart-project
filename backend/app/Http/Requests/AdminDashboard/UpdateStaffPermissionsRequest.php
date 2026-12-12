<?php

namespace App\Http\Requests\AdminDashboard;

use App\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;

class UpdateStaffPermissionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->role === UserRole::Admin;
    }

    public function rules(): array
    {
        return [
            // Staff role can be assigned or reverted to customer; admin promotion requires explicit Admin action
            'role' => ['sometimes', 'in:staff,customer'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', 'exists:permissions,slug'],
        ];
    }
}
