<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['kind', 'source_id', 'message', 'attempts', 'first_attempt_at', 'retry_at',
    'sent_at', 'failed_at', 'provider_id', 'last_http_status'])]
#[Hidden(['message'])]
class PurchaseEmail extends Model
{
    use HasUuids;

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'message' => 'encrypted:array',
            'attempts' => 'integer',
            'first_attempt_at' => 'datetime',
            'retry_at' => 'datetime',
            'sent_at' => 'datetime',
            'failed_at' => 'datetime',
        ];
    }
}
