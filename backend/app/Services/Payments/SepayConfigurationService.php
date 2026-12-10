<?php

namespace App\Services\Payments;

use App\Enums\UserRole;
use App\Models\SepayConnection;
use App\Models\User;
use App\Notifications\PaymentConfigurationNotification;
use App\Repositories\Payments\SepayRepository;
use App\Services\AdminDashboard\AuditLogService;
use App\Services\Auth\AccountEmailVerificationService;
use App\Services\Software\LicenseService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

use function Illuminate\Support\defer;

class SepayConfigurationService
{
    public function __construct(
        private readonly SepayRepository $sepay,
        private readonly LicenseService $licenses,
        private readonly AuditLogService $audit,
        private readonly SepayIntentService $intents,
        private readonly AccountEmailVerificationService $emailVerification,
    ) {}

    public function scope(User $actor, string $type): string
    {
        abort_unless(config('sepay.enabled'), 404);
        if ($type === 'platform') {
            abort_unless($actor->role === UserRole::Admin, 403);

            return 'platform';
        }
        abort_if($actor->role === UserRole::Staff, 403);
        $access = $this->licenses->desktopAdminAccess($actor->id);
        abort_unless($access['available'], 403, 'Tài khoản chưa có quyền quản trị Photo Booth.');

        return 'booth:'.$access['workspace'];
    }

    public function settings(User $actor, string $type): array
    {
        $id = $this->scope($actor, $type);
        $scope = $this->sepay->scope($id);
        $active = $this->sepay->connection($scope?->active_id);
        $diagnostic = $active ? $this->sepay->latestDiagnostic($id, $active->id) : null;

        return [
            'verified_email' => $actor->email_verified_at !== null,
            'verification_email' => $actor->email_verified_at === null ? $actor->email : null,
            'mode' => config('sepay.mode'),
            'banks' => array_keys(config('sepay.banks')),
            'active' => $this->describe($active, $actor),
            'draft' => $this->describe($this->sepay->connection($scope?->draft_id), $actor),
            'retired' => array_map($this->describe(...), $this->sepay->retiredConnections($id)),
            'diagnostic' => $diagnostic ? $this->intents->view($diagnostic) : null,
        ];
    }

    public function history(User $actor, string $type): \Illuminate\Contracts\Pagination\LengthAwarePaginator
    {
        return $this->sepay->history($this->scope($actor, $type));
    }

    public function change(User $actor, string $type, string $action, array $data): array
    {
        if (in_array($action, ['send-email-code', 'verify-email-code'], true)) {
            $this->scope($actor, $type);
            match ($action) {
                'send-email-code' => $this->emailVerification->send($actor),
                'verify-email-code' => $this->emailVerification->verify($actor, $data['code']),
            };

            return $this->settings($actor->refresh(), $type);
        }
        if ($action === 'propose') {
            return $this->propose($actor, $type, $data);
        }
        $version = $data['version'];
        $password = $data['password'];
        if ($action === 'reveal-keys') {
            return $this->revealKeys($actor, $type, $version, $password);
        }
        match ($action) {
            'resend' => $this->resend($actor, $type, $version, $password),
            'approve' => $this->approve($actor, $type, $version, $data['code'], $password),
            'activate' => $this->activate($actor, $type, $version, $password),
            'pause' => $this->pause($actor, $type, $version, $password),
            'revoke' => $this->revoke($actor, $type, $version, $password),
            'diagnostic' => $this->startDiagnostic($actor, $type, $version, $password),
        };

        return $this->settings($actor, $type);
    }

    public function diagnostic(User $actor, string $type, string $reference): array
    {
        $id = $this->scope($actor, $type);
        $intent = $this->sepay->diagnostic($id, $reference);
        abort_unless($intent, 404);

        return $this->intents->view($intent);
    }

    private function startDiagnostic(User $actor, string $type, string $version, string $password): void
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);
        $this->intents->diagnostic($id, $version, $actor->id);
    }

    public function propose(User $actor, string $type, array $data): array
    {
        $scopeId = $this->scope($actor, $type);
        $this->reauthenticate($actor, $data['password']);
        [$connection, $secret, $code] = DB::transaction(function () use ($actor, $scopeId, $data): array {
            $scope = $this->sepay->scope($scopeId, lock: true);
            $previous = $this->sepay->connection($scope->draft_id, lock: true);
            $this->checkCooldown($previous);
            $previous?->update(['status' => 'superseded', 'otp_digest' => null]);
            $secret = bin2hex(random_bytes(32));
            $connection = $this->sepay->createConnection([
                'scope_id' => $scopeId, 'user_id' => $actor->id, 'public_id' => (string) Str::uuid(),
                'mode' => config('sepay.mode'), 'bank' => $data['bank'], 'account' => $data['account'],
                'holder' => $data['holder'], 'va' => $data['va'] ?? null,
                'va_kind' => $data['va_kind'] ?? null, 'signing_secret' => $secret,
            ]);
            $scope->update(['draft_id' => $connection->id]);
            $code = $this->issueOtp($connection, $actor);

            return [$connection, $secret, $code];
        }, 3);
        defer(fn () => $actor->notify(new PaymentConfigurationNotification($code)));

        return $this->keyResponse($connection, $actor, $secret);
    }

    private function revealKeys(User $actor, string $type, string $version, string $password): array
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);

        return DB::transaction(function () use ($id, $actor, $version): array {
            $scope = $this->sepay->scope($id, lock: true);
            $connection = $this->sepay->byPublicId($version, lock: true);
            abort_unless($connection->scope_id === $id
                && in_array($connection->id, [(int) $scope->draft_id, (int) $scope->active_id], true), 404);
            abort_unless($this->canRevealKeys($connection, $actor), 403, 'Bạn không có quyền xem khóa của cấu hình này.');

            $keys = $this->keyResponse($connection, $actor, $connection->signing_secret);
            $this->audit->record($actor, 'payments', 'sepay.keys_viewed', SepayConnection::class, $connection->id);

            return $keys;
        }, 3);
    }

    private function keyResponse(SepayConnection $connection, User $actor, string $secret): array
    {
        return [
            'connection' => $this->describe($connection, $actor), 'secret' => $secret,
            'test_secret' => SepayWebhookService::testSecret($connection->public_id, $secret),
        ];
    }

    public function resend(User $actor, string $type, string $version, string $password): void
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);
        $code = DB::transaction(function () use ($actor, $id, $version): string {
            $draft = $this->draft($id, $actor, $version);
            abort_if($draft->approved_at !== null || $draft->otp_attempts >= 5, 409,
                'Bản cấu hình này không thể gửi lại mã. Hãy tạo cấu hình mới nếu cần.');
            $this->checkCooldown($draft);

            return $this->issueOtp($draft, $actor);
        }, 3);
        defer(fn () => $actor->notify(new PaymentConfigurationNotification($code)));
    }

    public function approve(User $actor, string $type, string $version, string $code, string $password): void
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);
        $approved = DB::transaction(function () use ($actor, $id, $version, $code): bool {
            $draft = $this->draft($id, $actor, $version);
            if (! $draft->otp_digest || $draft->otp_attempts >= 5 || $draft->otp_sent_at->copy()->addMinutes(5)->lte(now())) {
                return false;
            }
            if (! hash_equals($draft->otp_digest, $this->digest($draft, $actor, $code))) {
                $draft->increment('otp_attempts');

                return false;
            }
            $draft->update(['approved_at' => now(), 'otp_digest' => null]);
            $this->audit->record($actor, 'payments', 'sepay.configuration_approved', SepayConnection::class, $draft->id);

            return true;
        }, 3);
        if (! $approved) {
            throw ValidationException::withMessages(['code' => 'Mã không đúng, đã hết hạn hoặc đã hết lượt thử.']);
        }
    }

    public function activate(User $actor, string $type, string $version, string $password): void
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);
        DB::transaction(function () use ($actor, $id, $version): void {
            $scope = $this->sepay->scope($id, lock: true);
            $connection = $this->draft($id, $actor, $version);
            abort_unless($connection->approved_at && $connection->tested_at, 409, 'Cần phê duyệt OTP và nhận webhook kiểm tra.');
            $previous = $this->sepay->connection($scope->active_id, lock: true);
            if ($previous && $previous->status !== 'revoked') {
                $previous->update(['status' => 'retired']);
            }
            $connection->update(['status' => 'active']);
            $scope->update(['active_id' => $connection->id, 'draft_id' => null]);
            $this->audit->record($actor, 'payments', 'sepay.connection_activated', SepayConnection::class, $connection->id);
        }, 3);
        defer(fn () => $actor->notify(new PaymentConfigurationNotification(change: 'Đã bật kết nối nhận thanh toán mới.')));
    }

    public function pause(User $actor, string $type, string $version, string $password): void
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);
        DB::transaction(function () use ($actor, $id, $version): void {
            $scope = $this->sepay->scope($id, lock: true);
            $connection = $this->sepay->connection($scope->active_id, lock: true);
            abort_unless($connection?->public_id === $version && $connection->status === 'active', 409, 'Kết nối đã thay đổi.');
            $connection->update(['status' => 'paused']);
            $this->audit->record($actor, 'payments', 'sepay.connection_paused', SepayConnection::class, $connection->id);
        }, 3);
        defer(fn () => $actor->notify(new PaymentConfigurationNotification(change: 'Đã tạm dừng tạo thanh toán mới.')));
    }

    private function revoke(User $actor, string $type, string $version, string $password): void
    {
        $id = $this->scope($actor, $type);
        $this->reauthenticate($actor, $password);
        DB::transaction(function () use ($actor, $id, $version): void {
            $this->sepay->scope($id, lock: true);
            $connection = $this->sepay->byPublicId($version);
            abort_unless($connection->scope_id === $id, 404);
            $connection = $this->sepay->connection($connection->id, lock: true);
            abort_unless(in_array($connection->status, ['paused', 'retired'], true), 409, 'Hãy tạm dừng kết nối trước khi thu hồi khóa.');
            $connection->update(['status' => 'revoked', 'signing_secret' => bin2hex(random_bytes(32))]);
            $this->audit->record($actor, 'payments', 'sepay.connection_revoked', SepayConnection::class, $connection->id);
        }, 3);
        defer(fn () => $actor->notify(new PaymentConfigurationNotification(change: 'Đã thu hồi một khóa webhook trên MYFCam.')));
    }

    private function draft(string $id, User $actor, string $version): SepayConnection
    {
        $scope = $this->sepay->scope($id, lock: true);
        $draft = $this->sepay->connection($scope->draft_id, lock: true);
        abort_unless($draft?->public_id === $version && $draft->user_id === $actor->id, 409, 'Bản cấu hình đã thay đổi.');

        return $draft;
    }

    private function describe(?SepayConnection $connection, ?User $actor = null): ?array
    {
        if (! $connection) {
            return null;
        }
        $base = rtrim(config('app.url'), '/').'/api/v1/sepay/webhooks/'.$connection->public_id;

        return [
            'version' => $connection->public_id, 'state' => $connection->status,
            'bank' => $connection->bank, 'account' => $connection->account, 'holder' => $connection->holder,
            'va' => $connection->va, 'va_kind' => $connection->va_kind, 'secret_configured' => true,
            'can_reveal_keys' => $actor !== null && $this->canRevealKeys($connection, $actor),
            'webhook_url' => $base, 'test_url' => $base.'/test',
            'prefix' => SepayIntentService::PREFIX, 'suffix_length' => 12,
            'approved_at' => $connection->approved_at, 'tested_at' => $connection->tested_at,
            'last_webhook_at' => $connection->last_webhook_at, 'last_transaction_at' => $connection->last_transaction_at,
        ];
    }

    private function canRevealKeys(SepayConnection $connection, User $actor): bool
    {
        return $actor->email_verified_at !== null
            && $connection->user_id === $actor->id
            && $connection->mode === config('sepay.mode')
            && in_array($connection->status, ['draft', 'active', 'paused'], true);
    }

    private function reauthenticate(User $actor, string $password): void
    {
        abort_unless($actor->email_verified_at, 403, 'Cần xác minh email tài khoản trước khi cấu hình thanh toán.');
        if (strlen($password) > 72 || str_contains($password, "\0") || ! Hash::check($password, $actor->password)) {
            throw ValidationException::withMessages(['password' => 'Mật khẩu hiện tại không chính xác.']);
        }
    }

    private function checkCooldown(?SepayConnection $connection): void
    {
        abort_if($connection?->otp_sent_at?->copy()->addSeconds(60)->gt(now()), 429, 'Vui lòng đợi 60 giây để gửi mã mới.');
    }

    private function issueOtp(SepayConnection $connection, User $actor): string
    {
        do {
            $code = sprintf('%06d', random_int(0, 999999));
            $digest = $this->digest($connection, $actor, $code);
        } while ($digest === $connection->otp_digest);
        $connection->update(['otp_digest' => $digest, 'otp_sent_at' => now()]);

        return $code;
    }

    private function digest(SepayConnection $connection, User $actor, string $code): string
    {
        return hash_hmac('sha256', json_encode([
            'sepay-approve', $actor->id, $actor->password, $connection->scope_id, $connection->public_id,
            $connection->bank, $connection->account, $connection->holder, $connection->va, $connection->va_kind, $code,
        ], JSON_THROW_ON_ERROR), config('app.key'));
    }
}
