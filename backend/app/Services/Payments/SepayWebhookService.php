<?php

namespace App\Services\Payments;

use App\Models\SepayConnection;
use App\Repositories\Payments\SepayRepository;
use App\Services\Sales\PaymentService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use JsonException;

class SepayWebhookService
{
    public function __construct(private readonly SepayRepository $sepay, private readonly PaymentService $payments) {}

    public function receive(string $id, bool $test, string $raw, ?string $timestamp, ?string $signature): void
    {
        abort_unless(config('sepay.enabled'), 404);
        abort_if(strlen($raw) > 16384, 413);
        $connection = $this->sepay->byPublicId($id);
        abort_unless($connection->mode === config('sepay.mode'), 403);
        abort_if(in_array($connection->status, ['revoked', 'superseded'], true), 403);
        abort_unless($timestamp && preg_match('/\A[0-9]{10}\z/', $timestamp) && abs(now()->timestamp - (int) $timestamp) <= 300
            && $signature && preg_match('/\Asha256=[a-f0-9]{64}\z/', $signature), 401);

        $secret = $test ? self::testSecret($connection->public_id, $connection->signing_secret) : $connection->signing_secret;
        abort_unless(hash_equals('sha256='.hash_hmac('sha256', $timestamp.'.'.$raw, $secret), $signature), 401);

        try {
            $payload = json_decode($raw, true, 12, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            abort(422, 'JSON không hợp lệ.');
        }
        abort_unless(is_array($payload) && is_int($payload['id'] ?? null) && $payload['id'] >= 0, 422);

        if ($test) {
            DB::transaction(function () use ($connection): void {
                $locked = $this->sepay->connection($connection->id, lock: true);
                if ($locked->status === 'draft') {
                    $locked->update(['tested_at' => now(), 'last_webhook_at' => now()]);
                }
            }, 3);

            return;
        }

        if ($connection->mode !== 'live' || $payload['id'] === 0 || ($payload['transferType'] ?? null) !== 'in') {
            return;
        }
        $code = $payload['code'] ?? null;
        if (! is_string($code) || ! preg_match('/\AMFC[A-Z0-9]{12}\z/', $code)) {
            return;
        }
        $amount = $payload['transferAmount'] ?? null;
        $date = $payload['transactionDate'] ?? null;
        abort_unless(is_int($amount) && $amount > 0 && $amount <= 100000000000000 && is_string($date)
            && preg_match('/\A[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}\z/', $date), 422);
        $transferredAt = CarbonImmutable::createFromFormat('!Y-m-d H:i:s', $date, 'Asia/Ho_Chi_Minh');
        abort_unless($transferredAt && $transferredAt->format('Y-m-d H:i:s') === $date, 422);
        $transferredAt = $transferredAt->utc();
        $gateway = $payload['gateway'] ?? null;
        $gateway = is_string($gateway) ? strtolower(str_replace([' ', '-'], '', $gateway)) : '';
        $account = $payload['accountNumber'] ?? null;
        $va = $payload['subAccount'] ?? null;
        $reference = $payload['referenceCode'] ?? null;
        $transactionId = (string) $payload['id'];

        DB::transaction(function () use ($connection, $code, $gateway, $account, $va, $amount, $transferredAt, $reference, $transactionId): void {
            $locked = $this->sepay->connection($connection->id, lock: true);
            if (! in_array($locked->status, ['active', 'paused', 'retired'], true)) {
                return;
            }
            $locked->update(['last_webhook_at' => now()]);
            $intent = $this->sepay->intentByCode($code);
            if (! $intent || $intent->connection_id !== $locked->id || $intent->scope_id !== $locked->scope_id
                || ! in_array($gateway, [strtolower($intent->recipient['bank']), ...config('sepay.banks.'.$intent->recipient['bank'], [])], true)
                || $account !== $intent->recipient['account'] || ($intent->recipient['va'] && $va !== $intent->recipient['va'])
                || (! $intent->recipient['va'] && $va !== null && $va !== '')) {
                return;
            }
            $status = match (true) {
                in_array($intent->state, ['received', 'paid'], true) => 'repeat_payment',
                $intent->state === 'canceled' => 'canceled_order',
                ! $transferredAt->betweenIncluded($intent->created_at, $intent->expires_at) => 'outside_window',
                $amount !== $intent->amount => 'amount_mismatch',
                $intent->state !== 'waiting' => 'requires_review',
                default => 'accepted',
            };
            $receipt = $this->sepay->receipt($locked->scope_id, $locked->mode, $transactionId, [
                'connection_id' => $locked->id, 'intent_id' => $intent->id, 'amount' => $amount,
                'reference' => is_string($reference) && preg_match('/\A[A-Za-z0-9_.:\/-]{1,96}\z/', $reference) ? $reference : null,
                'transferred_at' => $transferredAt, 'status' => $status,
            ]);
            if (! $receipt->wasRecentlyCreated) {
                return;
            }
            $locked->update(['last_transaction_at' => now()]);
            if ($status === 'accepted') {
                $state = match ($intent->kind) {
                    'booth', 'diagnostic' => 'paid',
                    'software' => 'received',
                    'sale' => $this->payments->completeSepayOrder($intent) ? 'paid' : 'review',
                };
                if ($state === 'review') {
                    $receipt->update(['status' => 'requires_review']);
                }
                $intent->update(['state' => $state]);
            } elseif ($intent->state === 'waiting') {
                $intent->update(['state' => 'review']);
            }
        }, 3);
    }

    public static function testSecret(string $id, string $secret): string
    {
        return hash_hmac('sha256', 'sepay-test:'.$id, $secret);
    }
}
