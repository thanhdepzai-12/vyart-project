<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'software_plan_id', 'key_hash', 'desktop_access_key', 'desktop_admin_pin', 'device_limit', 'activated_at', 'expires_at', 'revoked_at'])]
#[Hidden(['key_hash', 'desktop_access_key', 'desktop_admin_pin'])]
class SoftwareLicense extends Model
{
    protected function casts(): array
    {
        return [
            'device_limit' => 'integer', 'activated_at' => 'datetime', 'expires_at' => 'datetime', 'revoked_at' => 'datetime',
            'desktop_access_key' => 'encrypted', 'desktop_admin_pin' => 'encrypted',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SoftwarePlan::class, 'software_plan_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function activations(): HasMany
    {
        return $this->hasMany(SoftwareActivation::class);
    }

    public function active(): bool
    {
        return $this->revoked_at === null && ($this->expires_at === null || $this->expires_at->isFuture());
    }
}
