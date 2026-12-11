<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PhotoBoothFrameCategory extends Model
{
    protected $table = 'photobooth_frame_categories';

    protected $fillable = [
        'name',
        'slug',
        'description',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function frames(): HasMany
    {
        return $this->hasMany(PhotoBoothFrame::class, 'category_id');
    }
}
