<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PhotoBoothSetting extends Model
{
    protected $table = 'photobooth_settings';

    protected $fillable = [
        'key',
        'value',
    ];

    protected function casts(): array
    {
        return [
            'value' => 'array',
        ];
    }
}
