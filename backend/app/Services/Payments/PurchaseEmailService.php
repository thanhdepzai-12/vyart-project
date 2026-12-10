<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Models\Payment;
use App\Models\PurchaseEmail;
use App\Models\SoftwareLicense;
use App\Models\SoftwarePurchase;
use App\Models\User;
use App\Repositories\Auth\UserRepository;
use App\Repositories\Payments\PurchaseEmailRepository;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Symfony\Component\Mime\Address;

class PurchaseEmailService
{
    private const ENDPOINT = 'https://api.resend.com/emails';

    public function __construct(
        private readonly PurchaseEmailRepository $emails,
        private readonly UserRepository $users,
    ) {}

    public function receipt(Order $order, Payment $payment): void
    {
        $buyer = $this->users->find($order->user_id);
        $this->record('order', $order->id, $buyer, [
            'title' => 'Đã nhận thanh toán đơn hàng',
            'subject' => 'VYART | Biên nhận đơn hàng '.$order->code,
            'code' => $order->code,
            'paidAt' => $payment->verified_at->copy()->timezone('Asia/Ho_Chi_Minh')->format('H:i d/m/Y'),
            'method' => $payment->method === 'cod' ? 'Thanh toán khi nhận hàng' : 'Chuyển khoản ngân hàng',
            'amount' => $this->vnd($payment->amount),
            'customerPhone' => $order->customer_info['phone'] ?? '—',
            'items' => $order->items->map(fn ($item) => [
                'title' => $item->title,
                'quantity' => $item->quantity,
                'unitPrice' => $this->vnd($item->unit_price),
                'subtotal' => $this->vnd($item->unit_price * $item->quantity),
            ])->all(),
            'action' => 'Xem đơn hàng',
            'url' => $this->url('/profile?tab=history&type=products&order='.$order->id),
        ]);
    }

    public function activation(SoftwarePurchase $purchase, SoftwareLicense $license, ?string $accessKey): void
    {
        $product = $purchase->plan->product->name;
        $this->record('software', $purchase->id, $purchase->user, [
            'title' => 'Phần mềm của bạn đã sẵn sàng',
            'subject' => 'VYART | Bản quyền '.$product.' · '.$purchase->code,
            'code' => $purchase->code,
            'paidAt' => $purchase->verified_at->copy()->timezone('Asia/Ho_Chi_Minh')->format('H:i d/m/Y'),
            'method' => 'Chuyển khoản ngân hàng',
            'amount' => $this->vnd($purchase->amount),
            'product' => $product,
            'plan' => $purchase->plan->name,
            'key' => $accessKey,
            'deviceLimit' => $license->device_limit,
            'expires' => $license->expires_at?->copy()->timezone('Asia/Ho_Chi_Minh')->format('d/m/Y') ?? 'Trọn đời',
            'action' => 'Mở Phần mềm của tôi',
            'url' => $this->url('/profile?tab=software'),
            'downloadUrl' => $this->url('/download'),
        ]);
    }

    public function deliverDue(): int
    {
        if (! config('services.resend.key') || ! config('services.resend.purchase_from_address')) {
            return 0;
        }
        $from = new Address(config('services.resend.purchase_from_address'), config('services.resend.purchase_from_name'));
        $sent = 0;
        foreach ($this->emails->dueIds() as $id) {
            DB::transaction(function () use ($id, $from): void {
                $email = $this->emails->lockPending($id);
                if ($email && $email->first_attempt_at === null) {
                    $email->update([
                        'first_attempt_at' => now(),
                        'message' => $this->resendPayload($email, $from),
                    ]);
                }
            });
            $sent += (int) DB::transaction(function () use ($id): bool {
                $email = $this->emails->lockPending($id);

                return $email ? $this->deliver($email) : false;
            });
        }

        return $sent;
    }

    private function resendPayload(PurchaseEmail $email, Address $from): array
    {
        $snapshot = $email->message;
        $details = $snapshot['details'];
        $message = [
            'to' => [$snapshot['recipient']],
            'from' => $from->toString(),
            'subject' => $details['subject'],
        ];
        $template = match ($email->kind) {
            'order' => config('services.resend.order_template'),
            'software' => filled($details['key'] ?? null) ? config('services.resend.software_template') : null,
            default => null,
        };

        if (filled($template)) {
            $variables = [
                'ORDER_CODE' => $details['code'],
                'AMOUNT' => $details['amount'],
                'CUSTOMER_NAME' => $details['name'],
            ];
            $variables += $email->kind === 'order' ? $this->orderVariables($details) : [
                'SOFTWARE_NAME' => $details['product'],
                'PLAN_NAME' => $details['plan'],
                'DEVICE_LIMIT' => $details['deviceLimit'],
                'EXPIRES_AT' => $details['expires'],
                'ACCESS_KEY' => $details['key'],
            ];

            return $message + ['template' => [
                'id' => $template,
                'variables' => array_map(fn ($value) => e((string) $value), $variables),
            ]];
        }

        $view = $details + ['logoUrl' => $this->url('/Images/vyart-silver.png')];

        return $message + [
            'html' => view('emails.purchase', $view)->render(),
            'text' => view('emails.purchase-text', $view)->render(),
        ];
    }

    private function orderVariables(array $details): array
    {
        $items = $details['items'];
        $products = array_map(fn (array $item) => $item['title'].' × '.$item['quantity'], $items);

        return [
            'PRODUCT_NAME' => Str::limit(implode(' · ', $products), 320),
            'QUANTITY' => array_sum(array_column($items, 'quantity')),
            'CUSTOMER_PHONE' => $details['customerPhone'] ?? '—',
            'PAYMENT_METHOD' => $details['method'],
            'PAID_AT' => $details['paidAt'],
        ];
    }

    private function deliver(PurchaseEmail $email): bool
    {
        if ($email->first_attempt_at->copy()->addHours(23)->lte(now())) {
            $email->update(['failed_at' => now(), 'message' => null]);

            return false;
        }
        $message = $email->message;
        $status = null;
        $providerId = null;
        try {
            $response = Http::withToken(config('services.resend.key'))->acceptJson()
                ->withHeaders(['Idempotency-Key' => 'myfcam-purchase/'.$email->id])
                ->connectTimeout(3)->timeout(8)->post(self::ENDPOINT, $message);
            $status = $response->status();
            $providerId = $response->successful() ? $response->json('id') : null;
        } catch (ConnectionException) {
            // Retry transport errors without recording the request or the license key.
        }
        $attempts = $email->attempts + 1;
        $accepted = is_string($providerId) && $providerId !== '' && strlen($providerId) <= 128;
        $failed = ! $accepted && $attempts >= 9;
        $email->update([
            'attempts' => $attempts, 'last_http_status' => $status,
            'sent_at' => $accepted ? now() : null, 'provider_id' => $accepted ? $providerId : null,
            'failed_at' => $failed ? now() : null,
            'retry_at' => now()->addMinutes(min(120, 2 ** $attempts)),
            'message' => $accepted || $failed ? null : $message,
        ]);

        return $accepted;
    }

    private function record(string $kind, int $source, User $buyer, array $details): void
    {
        $this->emails->record($kind, $source, [
            'recipient' => $buyer->email,
            'details' => $details + ['name' => $buyer->name],
        ]);
    }

    private function url(string $path): string
    {
        return rtrim((string) config('app.frontend_url'), '/').$path;
    }

    private function vnd(int $amount): string
    {
        return number_format($amount, 0, ',', '.').' ₫';
    }
}
