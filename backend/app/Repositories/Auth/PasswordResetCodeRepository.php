<?php

namespace App\Repositories\Auth;

use App\Models\PasswordResetCode;
use App\Models\User;

class PasswordResetCodeRepository
{
    // Callers hold the user's row lock throughout the recovery operation.
    public function find(User $user): ?PasswordResetCode
    {
        return PasswordResetCode::query()->find($user->id);
    }

    public function issue(User $user, string $codeHash, int $minutes): void
    {
        $record = $this->find($user) ?? new PasswordResetCode;
        $record->user_id = $user->id;
        $record->fill([
            'code_hash' => $codeHash, 'token_hash' => null, 'attempts' => 0,
            'issued_at' => now(), 'expires_at' => now()->addMinutes($minutes),
        ])->save();
    }
}
