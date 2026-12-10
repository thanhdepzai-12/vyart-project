<?php

namespace App\Services\Software;

use App\Models\SepayIntent;
use App\Models\SoftwareLicense;
use App\Models\SoftwarePurchase;
use App\Repositories\Software\SoftwareRepository;
use App\Services\Payments\PurchaseEmailService;
use App\Services\Payments\SepayIntentService;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class LicenseService
{
    public const DESKTOP_PRODUCTS = ['myfcam-photobooth-desktop', 'photobooth-pro'];

    public function __construct(
        private readonly SoftwareRepository $software,
        private readonly SepayIntentService $sepay,
        private readonly PurchaseEmailService $purchaseEmails,
    ) {}

    public function purchases(?int $userId): LengthAwarePaginator
    {
        return $this->software->purchases($userId);
    }

    public function licenses(?int $userId): LengthAwarePaginator
    {
        return $this->software->licenses($userId);
    }

    public function desktopAdminAccess(int $userId): array
    {
        $available = $this->software->hasIssuedDesktopLicense($userId, self::DESKTOP_PRODUCTS);

        return ['available' => $available, 'workspace' => $available ? $this->desktopWorkspace($userId) : null];
    }

    private function desktopWorkspace(int $userId): string
    {
        return substr(hash_hmac('sha256', 'desktop-workspace:'.$userId, (string) config('app.key')), 0, 24);
    }

    public function purchase(int $userId, int $planId, ?string $checkoutKey = null): SoftwarePurchase
    {
        return DB::transaction(function () use ($userId, $planId, $checkoutKey): SoftwarePurchase {
            $this->software->lockUser($userId);
            if ($checkoutKey && ($existing = $this->software->byCheckoutKey($userId, $checkoutKey))) {
                abort_unless($existing->software_plan_id === $planId, 409, 'Mã tạo đơn đã dùng cho gói khác.');

                return $existing;
            }
            $plan = $this->software->plan($planId);
            $status = $plan->price === 0 ? 'paid' : 'unpaid';
            $license = $this->software->licenseForPlan($userId, $planId);
            if ($license?->revoked_at || ($license && in_array($plan->kind, ['free', 'trial', 'lifetime'], true))) {
                throw ValidationException::withMessages(['plan_id' => 'Bạn đã dùng gói này hoặc bản quyền đã bị thu hồi.']);
            }
            if ($status === 'unpaid') {
                abort_unless($this->sepay->platformAvailable(), 503, 'Thanh toán qua SePay hiện chưa khả dụng.');
                $pending = $this->software->pending($userId, $planId);
                if ($pending) {
                    $intent = $this->sepay->forPurchase($pending);
                    if ($intent && ($intent->state !== 'waiting' || $intent->expires_at->isFuture())) {
                        return $this->software->rememberCheckout($pending, $checkoutKey);
                    }
                    if ($intent) {
                        $pending->update(['status' => 'expired']);
                    }
                }
            }
            $purchase = $this->software->createPurchase([
                'user_id' => $userId, 'software_plan_id' => $planId, 'code' => 'SW-'.Str::upper(Str::random(18)),
                'amount' => $plan->price, 'status' => $status, 'kind' => $plan->kind,
                'duration_days' => $plan->duration_days, 'device_limit' => $plan->device_limit,
            ]);
            if ($status === 'paid') {
                $this->grant($purchase, $license);
            } else {
                $this->sepay->platformPurchase($purchase, $plan->name);
            }

            return $this->software->rememberCheckout($purchase, $checkoutKey);
        }, 3);
    }

    public function instructions(int $userId, int $id): array
    {
        $purchase = $this->software->purchase($id, $userId);
        $intent = $this->sepay->forPurchase($purchase);
        if ($intent) {
            return $this->sepay->view($intent);
        }
        $status = match ($purchase->status) {
            'paid' => 'paid',
            'expired' => 'expired',
            'cancelled' => 'canceled',
            default => 'legacy',
        };

        return ['state' => $status, 'amount' => $purchase->amount, 'reference' => $purchase->code, 'qr_url' => null];
    }

    public function desktopCredentials(int $userId, int $id, ?string $pin = null): array
    {
        return DB::transaction(function () use ($userId, $id, $pin): array {
            $this->software->lockUser($userId);
            $license = $this->software->license($id, $userId);
            abort_unless($license->active() && in_array($license->plan->product->slug, self::DESKTOP_PRODUCTS, true), 403);
            abort_unless($this->software->hasPaidPurchase($userId, $license->software_plan_id), 403);

            $changes = [];
            if (! $license->key_hash) {
                $key = 'MFC-'.bin2hex(random_bytes(24));
                $changes = ['desktop_access_key' => $key, 'key_hash' => hash('sha256', $key)];
            }
            if ($pin !== null) {
                $changes['desktop_admin_pin'] = $pin;
            }
            if ($changes !== []) {
                $this->software->saveLicense($license, $changes);
            }

            return ['license_id' => $license->id, 'key' => $license->desktop_access_key, 'pin' => $license->desktop_admin_pin];
        }, 3);
    }

    public function purchaseCredentials(int $userId, int $id): array
    {
        $purchase = $this->software->purchase($id, $userId);
        abort_unless($purchase->status === 'paid', 403, 'Thanh toán đang chờ xác nhận.');
        $license = $this->software->licenseForPlan($userId, $purchase->software_plan_id);
        abort_unless($license, 404);

        return $this->desktopCredentials($userId, $license->id);
    }

    public function verifyPurchase(int $id, int $actor): SoftwarePurchase
    {
        return $this->settlePurchase($id, $actor);
    }

    public function completeSepayPurchase(SepayIntent $intent): void
    {
        abort_unless($intent->scope_id === 'platform' && $intent->kind === 'software' && $intent->state === 'received', 409);
        $this->settlePurchase((int) $intent->source, null, $intent);
    }

    private function settlePurchase(int $id, ?int $actor, ?SepayIntent $intent = null): SoftwarePurchase
    {
        $owner = $this->software->purchase($id)->user_id;

        return DB::transaction(function () use ($id, $actor, $owner, $intent): SoftwarePurchase {
            $this->software->lockUser($owner);
            $purchase = $this->software->purchase($id, lock: true);
            $linked = $this->sepay->forPurchase($purchase);
            abort_unless($intent?->id === $linked?->id, 409, 'Giao dịch này đang được xử lý qua SePay.');
            abort_unless($purchase->status === 'unpaid' || ($intent && $purchase->status === 'expired'),
                409, 'Giao dịch đã được xử lý.');
            if ($intent) {
                abort_unless($intent->buyer_id === $owner && $intent->amount === $purchase->amount, 409);
            }
            $license = $this->software->licenseForPlan($owner, $purchase->software_plan_id);
            abort_if($license?->revoked_at, 409, 'Bản quyền đã bị thu hồi.');
            $license = $this->grant($purchase, $license);
            $verified = $this->software->verifyPurchase($purchase, $actor);
            $this->purchaseEmails->activation($verified, $license, $license->desktop_access_key);

            return $verified;
        }, 3);
    }

    public function key(int $userId, int $id): string
    {
        [$license, $key] = DB::transaction(function () use ($userId, $id): array {
            $this->software->lockUser($userId);
            $license = $this->software->license($id, $userId);
            abort_unless($license->active(), 403, 'Bản quyền đã hết hạn hoặc bị thu hồi.');
            if ($license->desktop_access_key) {
                return [$license, $license->desktop_access_key];
            }
            abort_if($license->key_hash !== null, 409, 'Mã bản quyền đã được cấp.');
            $key = 'MFC-'.bin2hex(random_bytes(24));
            $attributes = ['key_hash' => hash('sha256', $key)];
            if (in_array($license->plan->product->slug, self::DESKTOP_PRODUCTS, true)) {
                $attributes['desktop_access_key'] = $key;
            }
            $this->software->saveLicense($license, $attributes);

            return [$license, $key];
        }, 3);

        $this->sendKeyEmail($license, $key);

        return $key;
    }

    public function issueKeyByAdmin(int $id): array
    {
        [$license, $key] = DB::transaction(function () use ($id): array {
            $license = $this->software->license($id);
            abort_unless($license->active(), 403, 'Bản quyền đã hết hạn hoặc bị thu hồi.');
            $key = 'MFC-'.bin2hex(random_bytes(24));
            $attributes = ['key_hash' => hash('sha256', $key)];
            if (in_array($license->plan->product->slug, self::DESKTOP_PRODUCTS, true)) {
                $attributes['desktop_access_key'] = $key;
            }
            $this->software->saveLicense($license, $attributes);

            return [$license, $key];
        }, 3);

        $this->sendKeyEmail($license, $key);

        return [
            'key' => $key,
            'email' => $license->user?->email,
            'product' => $license->plan->product->name,
            'plan' => $license->plan->name,
        ];
    }

    public function verifyKey(string $key, string $device, ?string $workspace = null): array
    {
        return DB::transaction(function () use ($key, $device, $workspace): array {
            $license = $this->software->lockByKeyHash(hash('sha256', $key));
            if (! $license?->active()
                || ! $license->plan->product->is_active) {
                return ['valid' => false];
            }
            if ($workspace !== null && (! hash_equals($this->desktopWorkspace($license->user_id), $workspace)
                || ! in_array($license->plan->product->slug, self::DESKTOP_PRODUCTS, true)
                || ! $this->software->hasPaidPurchase($license->user_id, $license->software_plan_id))) {
                return ['valid' => false];
            }
            if (! $this->software->activateDevice($license, hash('sha256', $device))) {
                return ['valid' => false];
            }
            if ($license->activated_at === null) {
                $this->software->saveLicense($license, ['activated_at' => now()]);
            }

            return [
                'valid' => true, 'expires_at' => $license->expires_at?->toISOString(),
                'desktop_pin_managed' => in_array($license->plan->product->slug, self::DESKTOP_PRODUCTS, true),
            ];
        }, 3);
    }

    public function verifyDesktopPin(string $key, string $device, string $pin): bool
    {
        $license = $this->software->desktopPinLicense(hash('sha256', $key), hash('sha256', $device));

        return $license?->active() && $license->desktop_admin_pin !== null && hash_equals($license->desktop_admin_pin, $pin);
    }

    public function revoke(int $id): SoftwareLicense
    {
        return DB::transaction(function () use ($id): SoftwareLicense {
            $license = $this->software->license($id);

            return $this->software->saveLicense($license, ['revoked_at' => $license->revoked_at ?? now()]);
        }, 3);
    }

    private function grant(SoftwarePurchase $purchase, ?SoftwareLicense $license): SoftwareLicense
    {
        $base = $license?->expires_at?->isFuture() ? $license->expires_at->copy() : now();
        $attributes = [
            'user_id' => $purchase->user_id, 'software_plan_id' => $purchase->software_plan_id,
            'device_limit' => $purchase->device_limit,
            'expires_at' => $purchase->duration_days === null ? null : $base->addDays($purchase->duration_days),
        ];
        if (! $license?->key_hash && in_array($purchase->plan->product->slug, self::DESKTOP_PRODUCTS, true)) {
            $key = 'MFC-'.bin2hex(random_bytes(24));
            $attributes += ['desktop_access_key' => $key, 'key_hash' => hash('sha256', $key)];
        }
        return $this->software->saveLicense($license, $attributes);
    }

    private function sendKeyEmail(SoftwareLicense $license, string $key): void
    {
        $email = $license->user?->email;
        if (! $email) {
            return;
        }
        $product = $license->plan->product->name;
        $plan = $license->plan->name;
        $expires = $license->expires_at ? $license->expires_at->format('d/m/Y H:i') : 'Trọn đời';
        $body = "Xin chào {$license->user->name},\n\n"
            ."Bản quyền phần mềm {$product} ({$plan}) của bạn đã sẵn sàng.\n\n"
            ."Mã kích hoạt vào app:\n{$key}\n\n"
            ."Giới hạn thiết bị: {$license->device_limit}\n"
            ."Hạn sử dụng: {$expires}\n\n"
            ."Mở ứng dụng MYFCam Photo Booth trên máy tính và dán mã trên để kích hoạt.\n";
        try {
            Mail::raw($body, static function ($message) use ($email, $product, $plan): void {
                $message->to($email)->subject("MYFCam - Mã kích hoạt {$product} ({$plan})");
            });
        } catch (\Throwable $error) {
            report($error);
        }
    }
}
