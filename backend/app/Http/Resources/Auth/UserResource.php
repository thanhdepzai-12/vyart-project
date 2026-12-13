<?php

namespace App\Http\Resources\Auth;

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
            'disabled' => $this->disabled_at !== null,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
