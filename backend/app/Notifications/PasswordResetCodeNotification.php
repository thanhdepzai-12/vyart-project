<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class PasswordResetCodeNotification extends Notification
{
    public function __construct(public readonly string $code, private readonly int $minutes) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Mã đặt lại mật khẩu MYFCam')
            ->greeting('Đặt lại mật khẩu MYFCam')
            ->line('Nhập mã 6 số dưới đây trên trang khôi phục mật khẩu của MYFCam.')
            ->line('**'.$this->code.'**')
            ->line("Mã có hiệu lực trong {$this->minutes} phút.")
            ->line('Nếu bạn không yêu cầu đổi mật khẩu, bạn có thể bỏ qua email này.');
    }
}
