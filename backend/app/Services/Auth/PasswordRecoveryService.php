<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Notifications\PasswordResetCodeNotification;
use App\Repositories\Auth\PasswordResetCodeRepository;
use App\Repositories\Auth\UserRepository;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

use function Illuminate\Support\defer;

class PasswordRecoveryService
{
    private const CODE_MINUTES = 10;
    private const RESEND_SECONDS = 60;
    private const MAX_ATTEMPTS = 5;
    private const TOKEN_PREFIX = 'otp_';

    public function __construct(
        private readonly UserRepository $users,
        private readonly PasswordResetCodeRepository $codes,
    ) {}

    public function requestCode(string $email): void
    {
        $delivery = DB::transaction(function () use ($email): ?array {
            $user = $this->users->byEmail($email, lock: true);
            if (! $user?->canSignIn()) {
                return null;
            }
            $record = $this->codes->find($user);
            if ($record && $record->issued_at->copy()->addSeconds(self::RESEND_SECONDS)->isFuture()) {
                return null;
            }

            $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $this->codes->issue($user, $this->digest($user, 'code', $code), self::CODE_MINUTES);

            return [$user, $code];
        }, 3);

        if ($delivery) {
            [$user, $code] = $delivery;
            defer(function () use ($user, $code): void {
                try {
                    $user->notify(new PasswordResetCodeNotification($code, self::CODE_MINUTES));
                } catch (TransportExceptionInterface $exception) {
                    Log::error('Could not deliver a password recovery email.', ['transport_error' => $exception::class]);
                }
            });
        }
    }

    public function verifyCode(string $email, string $code): string
    {
        $token = DB::transaction(function () use ($email, $code): ?string {
            $user = $this->users->byEmail($email, lock: true);
            $record = $user?->canSignIn() ? $this->codes->find($user) : null;
            if (! $record?->code_hash || ! $record->expires_at->isFuture() || $record->attempts >= self::MAX_ATTEMPTS) {
                return null;
            }
            if (! hash_equals($record->code_hash, $this->digest($user, 'code', $code))) {
                $record->increment('attempts');

                return null;
            }

            $token = self::TOKEN_PREFIX.bin2hex(random_bytes(32));
            $record->update([
                'code_hash' => null, 'token_hash' => $this->digest($user, 'token', $token),
                'expires_at' => now()->addMinutes(self::CODE_MINUTES),
            ]);

            return $token;
        }, 3);

        if ($token === null) {
            throw ValidationException::withMessages(['code' => 'Mã không đúng, đã hết hạn hoặc đã dùng hết lượt thử. Bạn có thể yêu cầu mã mới.']);
        }

        return $token;
    }

    public function resetPassword(array $data): void
    {
        $account = DB::transaction(function () use ($data): ?User {
            $user = $this->users->byEmail($data['email'], lock: true);
            if (! $user?->canSignIn()) {
                return null;
            }

            $record = $this->codes->find($user);
            $token = $data['token'];
            $valid = str_starts_with($token, self::TOKEN_PREFIX)
                ? $record?->token_hash && $record->expires_at->isFuture()
                    && hash_equals($record->token_hash, $this->digest($user, 'token', $token))
                : Password::tokenExists($user, $token);
            if (! $valid) {
                return null;
            }

            $this->users->update($user, [
                'password' => $data['password'], 'remember_token' => Str::random(60),
                'password_configured' => true,
                'email_verified_at' => $user->email_verified_at ?? now(),
            ]);
            $this->users->revokeSessions($user);
            $record?->delete();
            Password::deleteToken($user);

            return $user;
        }, 3);

        if (! $account) {
            throw ValidationException::withMessages(['token' => 'Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Hãy yêu cầu mã mới.']);
        }

        event(new PasswordReset($account));
    }

    private function digest(User $user, string $purpose, string $value): string
    {
        return hash_hmac('sha256', "{$purpose}|{$user->id}|{$user->password}|{$value}", config('app.key'));
    }
}
