<?php

namespace App\Models;

use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token', 'session_version'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $attributes = ['role' => UserRole::Customer->value, 'password_configured' => true];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'password_configured' => 'boolean',
            'role' => UserRole::class,
            'root_admin' => 'boolean',
            'disabled_at' => 'datetime',
        ];
    }

    public function canSignIn(): bool
    {
        return $this->disabled_at === null && UserRole::tryFrom((string) ($this->attributes['role'] ?? '')) !== null;
    }

    public function isAdmin(): bool
    {
        return $this->canSignIn() && $this->role === UserRole::Admin;
    }

    public function isRootAdmin(): bool
    {
        return $this->isAdmin() && $this->root_admin === true;
    }
}
