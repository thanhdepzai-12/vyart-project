<?php

namespace App\Services\Sales;

use App\Models\Order;
use App\Models\Payment;
use App\Models\SepayIntent;
use App\Repositories\Sales\OrderRepository;
use App\Repositories\Sales\PaymentRepository;
use App\Services\Payments\PurchaseEmailService;
use App\Services\Payments\SepayIntentService;
use App\Services\Storage\AssetStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PaymentService
{
    public function __construct(
        private readonly OrderRepository $orders,
        private readonly PaymentRepository $payments,
        private readonly AssetStorage $assets,
        private readonly SepayIntentService $sepay,
        private readonly PurchaseEmailService $purchaseEmails,
    ) {}

    public function options(): array
    {
        return ['cod' => true, 'bank_transfer' => $this->sepay->platformAvailable()];
    }

    public function instructions(int $userId, int $orderId): array
    {
        $order = $this->orders->find($orderId, $userId);
        abort_unless($order->payment->method === 'bank_transfer', 404);
        $status = match (true) {
            $order->payment->status === 'paid' => 'paid',
            $order->payment->status === 'refunded' => 'refunded',
            $order->status === 'cancelled' => 'canceled',
            default => 'legacy',
        };
        if (in_array($status, ['legacy', 'paid'], true) && ($intent = $this->sepay->forOrder($order))) {
            return $this->sepay->view($intent);
        }

        return ['state' => $status, 'amount' => $order->total_amount, 'reference' => $order->code, 'qr_url' => null];
    }

    public function upload(int $userId, int $orderId, UploadedFile $file): Order
    {
        $order = $this->orders->find($orderId, $userId);
        $this->validateProof($order, $order->payment);
        $key = $this->assets->store($file, 'payment-proofs', private: true);
        try {
            return DB::transaction(function () use ($userId, $orderId, $key): Order {
                $locked = $this->orders->lock($orderId);
                $payment = $this->orders->payment($orderId);
                $this->validateProof($locked, $payment);
                $this->payments->addProof($payment, $key);
                $this->payments->changeStatus($payment, 'pending_verification', $userId);

                return $this->orders->find($orderId, $userId);
            }, 3);
        } catch (\Throwable $error) {
            $this->assets->remove($key, private: true);
            throw $error;
        }
    }

    public function verify(int $actor, int $orderId, string $status): Order
    {
        return DB::transaction(function () use ($actor, $orderId, $status): Order {
            $order = $this->orders->lock($orderId);
            $payment = $this->orders->payment($orderId);
            abort_if($status === 'paid' && $this->sepay->forOrder($order), 409, 'Đơn này chờ xác nhận qua SePay.');
            $allowed = match ($status) {
                'paid' => $order->status !== 'cancelled' && (
                    ($payment->method === 'cod' && $order->status === 'shipping' && $payment->status === 'unpaid')
                    || ($payment->method === 'bank_transfer' && in_array($payment->status, ['unpaid', 'pending_verification', 'failed'], true))
                ),
                'failed' => $payment->status === 'pending_verification',
                'refunded' => $payment->status === 'paid' && $order->status === 'cancelled',
                default => false,
            };
            if (! $allowed) {
                throw ValidationException::withMessages(['status' => 'Trạng thái thanh toán không hợp lệ.']);
            }
            $this->payments->changeStatus($payment, $status, $actor, verified: $status === 'paid');
            if ($status === 'paid') {
                $this->purchaseEmails->receipt($order, $payment);
            }

            return $this->orders->find($orderId, null);
        }, 3);
    }

    public function download(int $orderId, int $proofId): string
    {
        $order = $this->orders->find($orderId, null);
        $proof = $this->payments->proof($order->payment, $proofId);

        return $this->assets->temporaryUrl($proof->object_key);
    }

    public function completeSepayOrder(SepayIntent $intent): bool
    {
        abort_unless($intent->scope_id === 'platform' && $intent->kind === 'sale', 409);
        $order = $this->orders->lock((int) $intent->source);
        $payment = $this->orders->payment($order->id);
        if ($order->status === 'cancelled' || $order->user_id !== $intent->buyer_id || (int) $order->total_amount !== $intent->amount
            || $payment->method !== 'bank_transfer' || $payment->status === 'paid') {
            return false;
        }
        $this->payments->changeStatus($payment, 'paid', null, verified: true);
        if ($order->status === 'pending') {
            $this->orders->changeStatus($order, 'confirmed', null);
        }
        $this->purchaseEmails->receipt($order, $payment);

        return true;
    }

    private function validateProof(Order $order, Payment $payment): void
    {
        if ($this->sepay->forOrder($order) || $order->status === 'cancelled' || $payment->method !== 'bank_transfer'
            || ! in_array($payment->status, ['unpaid', 'pending_verification', 'failed'], true)) {
            throw ValidationException::withMessages(['proof' => 'Đơn không nhận thêm minh chứng chuyển khoản.']);
        }
    }
}
