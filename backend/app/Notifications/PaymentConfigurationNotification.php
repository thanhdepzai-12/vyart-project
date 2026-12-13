<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PaymentConfigurationNotification extends Notification
{
    public function __construct(public readonly ?string $code = null, private readonly ?string $change = null) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)->subject('Cài đặt thanh toán MYFCam');
        if ($this->code !== null) {
            return $mail->line('Mã phê duyệt thay đổi tài khoản nhận tiền:')
                ->line('**'.$this->code.'**')->line('Mã có hiệu lực trong 5 phút.');
        }

        return $mail->line($this->change)->line('Nếu bạn không thực hiện thay đổi này, hãy liên hệ MYFCam.');
    }
}
