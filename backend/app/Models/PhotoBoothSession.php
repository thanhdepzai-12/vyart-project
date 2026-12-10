<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PhotoBoothSession extends Model
{
    public const UPDATED_AT = null;

    public const STATUS_STARTED = 'started';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_SAVED = 'saved';

    protected $table = 'photobooth_sessions';

    protected $fillable = [
        'user_id',
        'frame_id',
        'frame_config_snapshot',
        'session_token_hash',
        'status',
        'created_at',
        'completed_at',
    ];

    protected $hidden = [
        'session_token_hash',
    ];

    protected function casts(): array
    {
        return [
            'frame_config_snapshot' => 'array',
            'created_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function frame(): BelongsTo
    {
        return $this->belongsTo(PhotoBoothFrame::class, 'frame_id')->withTrashed();
    }

    public function photos(): HasMany
    {
        return $this->hasMany(PhotoBoothPhoto::class, 'session_id');
    }
}
