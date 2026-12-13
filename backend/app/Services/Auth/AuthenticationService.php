<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Repositories\Auth\UserRepository;
use Illuminate\Auth\SessionGuard;
use Illuminate\Contracts\Session\Session;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthenticationService
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly ProfileService $profiles,
        private readonly GooglePasswordSetup $passwordSetup,
    ) {}

    public function register(array $data, Session $session): User
    {
        try {
            $user = $this->users->create($data);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Email này đã được sử dụng.']);
        }

        return $this->signIn($user, $session);
    }

    public function login(array $data, Session $session): User
    {
        $user = $this->users->byEmail($data['email']);
        $password = $data['password'];
        if (! $user?->canSignIn() || strlen($password) > 72 || str_contains($password, "\0") || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages(['email' => 'Email hoặc mật khẩu không chính xác.']);
        }
        if (Hash::needsRehash($user->password)) {
            $this->users->update($user, ['password' => $password]);
        }

        return $this->signIn($user, $session);
    }

    public function signIn(User $user, Session $session): User
    {
        abort_unless($user->canSignIn(), 403);
        Auth::guard('web')->login($user);
        $session->regenerate();
        $session->put('account_session_version', $user->session_version);
        $this->passwordSetup->clear($session);

        return $this->profiles->show($user);
    }

    public function logout(Session $session): void
    {
        Auth::guard('web')->logout();
        $session->invalidate();
        $session->regenerateToken();
    }

    public function updatePassword(User $user, array $data, Session $session): void
    {
        $account = DB::transaction(function () use ($user, $data, $session): User {
            $account = $this->users->find($user->id, lock: true);
            $current = $data['current_password'] ?? null;
            if ($current === null && ! $this->passwordSetup->available($account, $session)) {
                throw ValidationException::withMessages([
                    'current_password' => $account->password_configured
                        ? 'Nhập mật khẩu hiện tại.'
                        : 'Đăng nhập lại bằng Google để đặt mật khẩu.',
                ]);
            }
            if ($current !== null && (strlen($current) > 72 || str_contains($current, "\0") || ! Hash::check($current, $account->password))) {
                throw ValidationException::withMessages(['current_password' => 'Mật khẩu hiện tại không chính xác.']);
            }
            $this->users->update($account, [
                'password' => $data['password'],
                'password_configured' => true,
                'remember_token' => Str::random(60),
            ]);
            $this->users->revokeSessions($account, $session->getId());

            return $account;
        }, 3);

        $this->passwordSetup->clear($session);
        $session->regenerate(true);
        $this->syncSessionPasswordHash($account, $session);
    }

    private function syncSessionPasswordHash(User $account, Session $session): void
    {
        $guard = Auth::guard('web');
        if (! $guard instanceof SessionGuard) {
            return;
        }

        $guard->setUser($account);
        if ($passwordHash = $account->getAuthPassword()) {
            $session->put('password_hash_'.$guard->name, $guard->hashPasswordForCookie($passwordHash));
        } else {
            $session->forget('password_hash_'.$guard->name);
        }
    }
}
