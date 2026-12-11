<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PasswordResetCode extends Model
{
    public $timestamps = false;

    protected $primaryKey = 'user_id';

    public $incrementing = false;

    protected $fillable = ['code_hash', 'token_hash', 'attempts', 'issued_at', 'expires_at'];

    protected $hidden = ['code_hash', 'token_hash'];

    protected function casts(): array
    {
        return ['issued_at' => 'datetime', 'expires_at' => 'datetime'];
    }
}
