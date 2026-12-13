<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Models\SepayIntent;
use App\Models\SoftwarePurchase;
use App\Repositories\Payments\SepayRepository;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SepayIntentService
{
    public const PREFIX = 'MFC';

    private const CHECKOUT_QR_MINUTES = 5;

    public function __construct(private readonly SepayRepository $sepay) {}

    public function platformPurchase(SoftwarePurchase $purchase, string $label): SepayIntent
    {
        return $this->create('platform', 'software', (string) $purchase->id, $purchase->amount, $label,
            $purchase->user_id, now()->addMinutes(self::CHECKOUT_QR_MINUTES));
    }

    public function booth(string $workspace, string $source, int $amount, string $label): SepayIntent
    {
        return $this->create('booth:'.$workspace, 'booth', $source, $amount, $label, null, now()->addMinutes(5));
    }

    public function platformOrder(Order $order): SepayIntent
    {
        $expiresAt = now()->addMinutes(self::CHECKOUT_QR_MINUTES);
        if ($order->hold_expires_at !== null) {
            $expiresAt = min($expiresAt, $order->hold_expires_at);
        }

        return $this->create('platform', 'sale', (string) $order->id, (int) $order->total_amount,
            'Đơn '.$order->code, $order->user_id, $expiresAt);
    }

    public function diagnostic(string $scopeId, string $version, int $requestedBy): void
    {
        DB::transaction(function () use ($scopeId, $version, $requestedBy): void {
            $scope = $this->sepay->scope($scopeId, lock: true);
            $connection = $this->sepay->connection($scope->active_id);
            abort_unless($connection?->public_id === $version && $connection->status === 'active', 409);
            $latest = $this->sepay->latestDiagnostic($scopeId, $connection->id);
            if ($latest && ($latest->state === 'paid' || ($latest->state === 'waiting' && $latest->expires_at->isFuture()))) {
                return;
            }
            $this->create($scopeId, 'diagnostic', (string) Str::uuid(), 10000, 'Kiểm tra chuyển khoản SePay', $requestedBy, now()->addMinutes(10));
        }, 3);
    }

    public function forOrder(Order $order): ?SepayIntent
    {
        return $this->sepay->sourced('platform', 'sale', (string) $order->id);
    }

    public function platformAvailable(): bool
    {
        if (! config('sepay.enabled') || config('sepay.mode') !== 'live') {
            return false;
        }
        $scope = $this->sepay->scope('platform');
        $connection = $this->sepay->connection($scope?->active_id);

        return $connection?->status === 'active' && $connection->mode === 'live';
    }

    public function forPurchase(SoftwarePurchase $purchase): ?SepayIntent
    {
        return $this->sepay->sourced('platform', 'software', (string) $purchase->id);
    }

    public function boothStatus(string $workspace, string $source, bool $cancel = false): SepayIntent
    {
        return DB::transaction(function () use ($workspace, $source, $cancel): SepayIntent {
            $intent = $this->sepay->sourced('booth:'.$workspace, 'booth', $source, lock: $cancel);
            abort_unless($intent, 404, 'Không tìm thấy thanh toán.');
            if ($cancel) {
                abort_unless($intent->state === 'waiting' || $intent->state === 'canceled', 409,
                    'Thanh toán đã được ghi nhận. Vui lòng liên hệ chủ booth.');
                $intent->update(['state' => 'canceled']);
            }

            return $intent;
        }, 3);
    }

    public function view(SepayIntent $intent): array
    {
        $recipient = $intent->recipient;
        $account = $recipient['va_kind'] === 'account' ? $recipient['va'] : $recipient['account'];
        $description = $intent->code;
        if ($recipient['va_kind'] === 'tkp') {
            $description = 'TKP'.$recipient['va'].' '.$description;
        }
        if ($recipient['bank'] === 'VietinBank') {
            $description = 'SEVQR '.$description;
        }
        $state = $intent->state === 'waiting' && $intent->expires_at->isPast() ? 'expired' : $intent->state;

        return [
            'reference' => $intent->code, 'amount' => $intent->amount, 'currency' => $intent->currency,
            'expires_at' => $intent->expires_at->toISOString(), 'state' => $state, 'label' => $intent->label,
            'name' => $recipient['bank'], 'holder' => $recipient['holder'],
            'account' => $account, 'description' => $description,
            'qr_url' => $state === 'waiting' ? $this->qrUrl($recipient['bank'], $account, $intent->amount, $description) : null,
        ];
    }

    private function qrUrl(string $bank, string $account, int $amount, string $description): string
    {
        return 'https://vietqr.app/img?'.http_build_query([
            'bank' => $bank, 'acc' => $account, 'amount' => $amount, 'des' => $description, 'template' => 'compact',
        ]);
    }

    private function create(string $scopeId, string $kind, string $source, int $amount, string $label, ?int $buyer, CarbonInterface $expiresAt): SepayIntent
    {
        abort_unless(config('sepay.enabled') && config('sepay.mode') === 'live', 503, 'Thanh toán SePay chưa được bật.');

        return DB::transaction(function () use ($scopeId, $kind, $source, $amount, $label, $buyer, $expiresAt): SepayIntent {
            $scope = $this->sepay->scope($scopeId, lock: true);
            $existing = $this->sepay->sourced($scopeId, $kind, $source);
            if ($existing) {
                abort_unless($existing->amount === $amount && $existing->label === $label && $existing->buyer_id === $buyer,
                    409, 'Mã yêu cầu đã được dùng với một thanh toán khác.');

                return $existing;
            }
            $connection = $this->sepay->connection($scope?->active_id);
            abort_unless($connection?->status === 'active' && $connection->mode === config('sepay.mode'),
                503, 'Bên bán chưa bật nhận thanh toán SePay.');

            return $this->sepay->createIntent([
                'connection_id' => $connection->id, 'scope_id' => $scopeId, 'kind' => $kind, 'source' => $source,
                'buyer_id' => $buyer, 'amount' => $amount, 'label' => $label,
                'code' => self::PREFIX.Str::upper(Str::random(12)),
                'expires_at' => $expiresAt,
                'recipient' => $connection->only(['bank', 'account', 'holder', 'va', 'va_kind']),
            ]);
        }, 3);
    }
}
