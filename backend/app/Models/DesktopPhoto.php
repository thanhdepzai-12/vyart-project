<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['user_id', 'upload_id', 'object_key', 'file_size', 'photo_date'])]
class DesktopPhoto extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['file_size' => 'integer'];
    }
}
