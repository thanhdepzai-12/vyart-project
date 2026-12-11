<?php

namespace App\Services\Auth;

use App\Models\User;
use Illuminate\Contracts\Session\Session;

final class GooglePasswordSetup
{
    private const SESSION_KEY = 'auth.google_password_setup';

    public function grant(User $user, Session $session): void
    {
        if ($user->password_configured) {
            return;
        }

        $session->put(self::SESSION_KEY, [
            'proof' => $this->proof($user),
            'expires_at' => now()->addMinutes(10)->getTimestamp(),
        ]);
    }

    public function available(User $user, Session $session): bool
    {
        $grant = $session->get(self::SESSION_KEY);

        return ! $user->password_configured
            && isset($grant['proof'], $grant['expires_at'])
            && $grant['expires_at'] > now()->getTimestamp()
            && hash_equals($grant['proof'], $this->proof($user));
    }

    public function clear(Session $session): void
    {
        $session->forget(self::SESSION_KEY);
    }

    private function proof(User $user): string
    {
        return hash_hmac('sha256', $user->id.'|'.$user->getAuthPassword(), config('app.key'));
    }
}
