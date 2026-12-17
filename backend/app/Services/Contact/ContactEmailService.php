<?php

namespace App\Services\Contact;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Symfony\Component\Mime\Address;

class ContactEmailService
{
    private const ENDPOINT = 'https://api.resend.com/emails';

    /**
     * @param  array{from_name: string, reply_to: string, phone_number: string, subject: string, message: string}  $data
     */
    public function send(array $data): string
    {
        $apiKey = trim((string) config('services.resend.key', ''));
        $fromAddress = trim((string) (config('services.resend.purchase_from_address') ?: config('mail.from.address', '')));
        $fromName = trim((string) (config('services.resend.purchase_from_name') ?: config('mail.from.name', 'VYART')));
        $toAddress = trim((string) config('services.resend.contact_to_address', 'mrthanh2006@gmail.com'));

        if ($apiKey === '' || $fromAddress === '' || $toAddress === '') {
            throw new RuntimeException('Dịch vụ gửi email Resend chưa được cấu hình đầy đủ trên máy chủ.');
        }

        $name = trim($data['from_name']);
        $replyTo = trim($data['reply_to']);
        $phone = trim($data['phone_number']);
        $topic = trim($data['subject']);
        $message = trim($data['message']);
        $sentAt = now()->timezone('Asia/Ho_Chi_Minh')->format('H:i d/m/Y');

        $from = (new Address($fromAddress, $fromName))->toString();
        $subject = sprintf('[VYART Liên hệ] %s — %s', $topic, $name);

        $payload = [
            'from' => $from,
            'to' => [$toAddress],
            'reply_to' => $replyTo,
            'subject' => $subject,
            'html' => $this->renderHtml($name, $replyTo, $phone, $topic, $message, $sentAt),
            'text' => $this->renderText($name, $replyTo, $phone, $topic, $message, $sentAt),
        ];

        try {
            $response = Http::withToken($apiKey)
                ->acceptJson()
                ->connectTimeout(5)
                ->timeout(12)
                ->post(self::ENDPOINT, $payload);
        } catch (ConnectionException $exception) {
            Log::warning('Resend contact email connection failed.', ['error' => $exception->getMessage()]);
            throw new RuntimeException('Không thể kết nối dịch vụ gửi email. Vui lòng thử lại sau ít phút.');
        }

        $providerId = $response->successful() ? $response->json('id') : null;
        if (! $response->successful() || ! is_string($providerId) || $providerId === '') {
            Log::warning('Resend contact email rejected.', [
                'status' => $response->status(),
                'body' => $response->json() ?? $response->body(),
            ]);
            throw new RuntimeException('Không thể gửi tin nhắn qua Resend lúc này. Vui lòng thử lại sau.');
        }

        return $providerId;
    }

    private function renderHtml(
        string $name,
        string $replyTo,
        string $phone,
        string $topic,
        string $message,
        string $sentAt,
    ): string {
        $safeName = e($name);
        $safeEmail = e($replyTo);
        $safePhone = e($phone);
        $safeTopic = e($topic);
        $safeMessage = nl2br(e($message));
        $safeSentAt = e($sentAt);

        return <<<HTML
<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Tin nhắn liên hệ từ VYART</title>
</head>
<body style="margin:0;padding:24px;background-color:#f3f6f4;font-family:'Segoe UI',Arial,sans-serif;color:#14211b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #dce5df;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#0b1410;padding:22px 28px;color:#eef4f0;">
        <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#9eb3a7;">VYART STOREFRONT</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">Tin nhắn liên hệ mới</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
          <tr>
            <td style="padding:8px 0;width:140px;color:#5a6e63;font-size:14px;">Họ và tên</td>
            <td style="padding:8px 0;font-size:14px;font-weight:600;color:#111d17;">{$safeName}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#5a6e63;font-size:14px;border-top:1px solid #edf2ef;">Email</td>
            <td style="padding:8px 0;font-size:14px;color:#111d17;border-top:1px solid #edf2ef;">
              <a href="mailto:{$safeEmail}" style="color:#1b5e3c;text-decoration:none;">{$safeEmail}</a>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#5a6e63;font-size:14px;border-top:1px solid #edf2ef;">Số điện thoại</td>
            <td style="padding:8px 0;font-size:14px;color:#111d17;border-top:1px solid #edf2ef;">{$safePhone}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#5a6e63;font-size:14px;border-top:1px solid #edf2ef;">Chủ đề</td>
            <td style="padding:8px 0;font-size:14px;font-weight:600;color:#111d17;border-top:1px solid #edf2ef;">{$safeTopic}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#5a6e63;font-size:14px;border-top:1px solid #edf2ef;">Thời gian gửi</td>
            <td style="padding:8px 0;font-size:14px;color:#111d17;border-top:1px solid #edf2ef;">{$safeSentAt}</td>
          </tr>
        </table>

        <div style="background:#f7faf8;border:1px solid #e1eae4;border-radius:8px;padding:16px 18px;">
          <div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#5a6e63;margin-bottom:8px;">Nội dung tin nhắn</div>
          <div style="font-size:14px;line-height:1.7;color:#14211b;">{$safeMessage}</div>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 28px;background:#f7faf8;border-top:1px solid #e6eee9;font-size:12px;color:#6c8075;">
        Bạn có thể bấm Trả lời (Reply) trực tiếp email này để phản hồi tới {$safeEmail}.
      </td>
    </tr>
  </table>
</body>
</html>
HTML;
    }

    private function renderText(
        string $name,
        string $replyTo,
        string $phone,
        string $topic,
        string $message,
        string $sentAt,
    ): string {
        return implode("\n", [
            'VYART — Tin nhắn liên hệ mới',
            '----------------------------------------',
            "Họ và tên: {$name}",
            "Email: {$replyTo}",
            "Số điện thoại: {$phone}",
            "Chủ đề: {$topic}",
            "Thời gian gửi: {$sentAt}",
            '----------------------------------------',
            'Nội dung tin nhắn:',
            $message,
        ]);
    }
}
