<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['software_product_id', 'version', 'platform', 'object_key', 'file_name', 'notes', 'is_public_free', 'is_published'])]
class SoftwareRelease extends Model
{
    protected function casts(): array
    {
        return ['is_public_free' => 'boolean', 'is_published' => 'boolean'];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(SoftwareProduct::class, 'software_product_id');
    }
}
