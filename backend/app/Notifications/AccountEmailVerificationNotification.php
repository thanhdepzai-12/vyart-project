<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AccountEmailVerificationNotification extends Notification
{
    public function __construct(public readonly string $code, private readonly int $minutes) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Mã xác minh email VYART')
            ->view(['html' => 'emails.verify-account-email', 'text' => 'emails.verify-account-email-text'], [
                'code' => $this->code,
                'minutes' => $this->minutes,
            ]);
    }
}
