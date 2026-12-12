<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Notifications\AccountEmailVerificationNotification;
use App\Repositories\Auth\UserRepository;
use Closure;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class AccountEmailVerificationService
{
    private const CODE_MINUTES = 10;
    private const RESEND_SECONDS = 60;
    private const MAX_ATTEMPTS = 5;

    public function __construct(private readonly UserRepository $users) {}

    public function send(User $actor): void
    {
        $key = $this->key($actor);
        $delivery = $this->locked($key, function () use ($actor, $key): ?array {
            $user = $this->users->find($actor->id);
            if ($user->email_verified_at) {
                return null;
            }
            $previous = Cache::get($key);
            abort_if($previous && $previous['issued_at'] + self::RESEND_SECONDS > now()->timestamp, 429,
                'Vui lòng đợi 60 giây trước khi gửi lại mã.');

            do {
                $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
                $digest = $this->digest($user, $code);
            } while ($digest === ($previous['digest'] ?? null));
            Cache::put($key, [
                'digest' => $digest, 'attempts' => 0, 'issued_at' => now()->timestamp,
                'expires_at' => now()->addMinutes(self::CODE_MINUTES)->timestamp,
            ], now()->addMinutes(self::CODE_MINUTES));

            return [$user, $code, $digest];
        });

        if ($delivery === null) {
            return;
        }
        [$user, $code, $digest] = $delivery;
        try {
            $user->notify(new AccountEmailVerificationNotification($code, self::CODE_MINUTES));
        } catch (TransportExceptionInterface $exception) {
            $this->locked($key, function () use ($key, $digest): void {
                if ((Cache::get($key)['digest'] ?? null) === $digest) {
                    Cache::forget($key);
                }
            });
            Log::error('Could not deliver an account email verification code.', ['transport_error' => $exception::class]);
            abort(503, 'Chưa gửi được mã xác minh. Vui lòng thử lại.');
        }
    }

    public function verify(User $actor, string $code): void
    {
        $key = $this->key($actor);
        $verified = $this->locked($key, function () use ($actor, $key, $code): bool {
            $verified = DB::transaction(function () use ($actor, $key, $code): bool {
                $user = $this->users->find($actor->id, lock: true);
                if ($user->email_verified_at) {
                    return true;
                }
                $challenge = Cache::get($key);
                $remaining = ($challenge['expires_at'] ?? 0) - now()->timestamp;
                if ($remaining <= 0 || $challenge['attempts'] >= self::MAX_ATTEMPTS) {
                    return false;
                }
                if (! hash_equals($challenge['digest'], $this->digest($user, $code))) {
                    $challenge['attempts']++;
                    Cache::put($key, $challenge, $remaining);

                    return false;
                }
                $this->users->update($user, ['email_verified_at' => now()]);

                return true;
            }, 3);

            if ($verified) {
                Cache::forget($key);
            }

            return $verified;
        });

        if (! $verified) {
            throw ValidationException::withMessages([
                'code' => 'Mã không đúng, đã hết hạn hoặc đã hết lượt thử. Bạn có thể yêu cầu mã mới.',
            ]);
        }
    }

    private function key(User $user): string
    {
        return 'auth:account-email-verification:'.$user->id;
    }

    private function digest(User $user, string $code): string
    {
        return hash_hmac('sha256', "verify-email|{$user->id}|{$user->email}|{$user->password}|{$code}", config('app.key'));
    }

    private function locked(string $key, Closure $callback): mixed
    {
        try {
            return Cache::lock($key.':lock', 15)->block(3, $callback);
        } catch (LockTimeoutException) {
            abort(409, 'Đang xử lý yêu cầu xác minh. Vui lòng thử lại.');
        }
    }
}
