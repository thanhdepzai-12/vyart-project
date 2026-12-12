<?php

namespace App\Http\Resources\Auth;

use App\Enums\UserRole;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'google_password_setup_available' => $this->whenNotNull($this->googlePasswordSetupAvailable),
            'role' => $this->role->value,
            'is_root_admin' => $this->isRootAdmin(),
            'created_at' => $this->created_at?->toISOString(),
            'permissions' => $this->role === UserRole::Staff ? ($this->permissionSlugs ?? []) : [],
        ];
    }
}
