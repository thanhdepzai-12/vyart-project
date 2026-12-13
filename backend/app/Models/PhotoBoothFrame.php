<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class PhotoBoothFrame extends Model
{
    use SoftDeletes;

    protected $table = 'photobooth_frames';

    protected $fillable = [
        'category_id',
        'name',
        'slug',
        'description',
        'frame_object_key',
        'thumbnail_object_key',
        'canvas_width',
        'canvas_height',
        'photo_count',
        'layout_config',
        'is_featured',
        'is_active',
        'sort_order',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'canvas_width' => 'integer',
            'canvas_height' => 'integer',
            'photo_count' => 'integer',
            'layout_config' => 'array',
            'is_featured' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(PhotoBoothFrameCategory::class, 'category_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(PhotoBoothSession::class, 'frame_id');
    }
}
