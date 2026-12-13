<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'slug', 'description', 'is_active', 'cover_object_key'])]
class SoftwareProduct extends Model
{
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function plans(): HasMany
    {
        return $this->hasMany(SoftwarePlan::class);
    }

    public function releases(): HasMany
    {
        return $this->hasMany(SoftwareRelease::class)->latest('id');
    }
}
