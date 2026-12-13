<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['software_product_id', 'name', 'description', 'kind', 'price', 'duration_days', 'device_limit', 'features', 'is_active', 'allow_photo_storage'])]
class SoftwarePlan extends Model
{
    protected $attributes = [
        'allow_photo_storage' => true,
    ];

    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'duration_days' => 'integer',
            'device_limit' => 'integer',
            'features' => 'array',
            'is_active' => 'boolean',
            'allow_photo_storage' => 'boolean',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(SoftwareProduct::class, 'software_product_id');
    }
}
