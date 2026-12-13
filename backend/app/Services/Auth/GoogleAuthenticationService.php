<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Repositories\Auth\UserRepository;
use Illuminate\Contracts\Session\Session;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;

class GoogleAuthenticationService
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly AuthenticationService $authentication,
        private readonly GooglePasswordSetup $passwordSetup,
    ) {}

    public function redirect(): RedirectResponse
    {
        if (! config('services.google.client_id') || ! config('services.google.client_secret') || ! config('services.google.redirect')) {
            return $this->finish('unavailable');
        }

        return Socialite::driver('google')->redirect();
    }

    public function callback(Session $session): RedirectResponse
    {
        try {
            $identity = Socialite::driver('google')->user();
        } catch (\Exception) {
            return $this->finish('failed');
        }

        if (! $identity instanceof GoogleUser || ($identity->getRaw()['email_verified'] ?? false) !== true
            || ! $identity->getId() || ! filter_var($identity->getEmail(), FILTER_VALIDATE_EMAIL)) {
            return $this->finish('failed');
        }

        try {
            $user = DB::transaction(function () use ($identity): ?User {
                $subject = (string) $identity->getId();
                $email = mb_strtolower($identity->getEmail());
                $linked = $this->users->socialUser('google', $subject);
                if ($linked) {
                    return $linked;
                }

                $account = $this->users->byEmail($email, lock: true);
                if ($account) {
                    if (! $account->canSignIn() || mb_strtolower($account->email) !== $email || ! str_ends_with($email, '@gmail.com') || ! $account->email_verified_at) {
                        return null;
                    }
                } else {
                    $account = $this->users->create([
                        'name' => Str::limit($identity->getName() ?: $email, 255, ''),
                        'email' => $email,
                        'password' => Str::random(64),
                    ]);
                    $this->users->update($account, ['email_verified_at' => now(), 'password_configured' => false]);
                }
                $this->users->linkSocial($account, 'google', $subject);

                return $account;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            $user = $this->users->socialUser('google', (string) $identity->getId());
        }
        if (! $user?->canSignIn()) {
            return $this->finish('email_in_use');
        }
        $account = $this->authentication->signIn($user, $session);
        $this->passwordSetup->grant($account, $session);

        return $this->finish('success');
    }

    private function finish(string $status): RedirectResponse
    {
        return redirect()->away(rtrim(config('app.frontend_url'), '/').'/login?oauth='.$status);
    }
}
