<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SepayConnection extends Model
{
    protected $guarded = [];

    protected $hidden = ['signing_secret', 'otp_digest'];

    protected function casts(): array
    {
        return [
            'signing_secret' => 'encrypted', 'otp_attempts' => 'integer',
            'otp_sent_at' => 'datetime', 'approved_at' => 'datetime', 'tested_at' => 'datetime',
            'last_webhook_at' => 'datetime', 'last_transaction_at' => 'datetime',
        ];
    }
}
