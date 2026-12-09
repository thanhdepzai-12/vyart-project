<?php

use App\Enums\UserRole;
use App\Repositories\Auth\UserRepository;
use App\Services\Payments\PurchaseEmailService;
use App\Services\Payments\SepayFulfillmentService;
use App\Services\Sales\OrderService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('myfcam:grant-admin {email} {--root : Cho phép tài khoản này cấp quyền Admin}', function (UserRepository $users): int {
    $account = $users->byEmail(mb_strtolower(trim($this->argument('email'))));
    if (! $account) {
        $this->error('Không tìm thấy tài khoản Laravel.');

        return 1;
    }
    if (! $this->confirm('Cấp quyền Admin trên cơ sở dữ liệu đang cấu hình?')) {
        return 0;
    }
    try {
        $attributes = ['role' => UserRole::Admin];
        if ($this->option('root')) {
            $attributes['root_admin'] = true;
        }
        $users->update($account, $attributes);
    } catch (UniqueConstraintViolationException) {
        $this->error('Hệ thống đã có quản trị viên gốc.');

        return 1;
    }
    $this->info('Đã cấp quyền Admin.');

    return 0;
})->purpose('Cấp quyền Admin cho tài khoản Laravel đã đăng ký');

Artisan::command('myfcam:expire-order-holds', function (OrderService $orders): void {
    $this->info('Đã hủy '.$orders->expireHolds().' đơn hết hạn giữ hàng.');
})->purpose('Hoàn kho cho các đơn chưa thanh toán đã hết hạn');

Schedule::command('myfcam:expire-order-holds')->everyMinute()->withoutOverlapping();

Artisan::command('myfcam:sepay-fulfill', function (SepayFulfillmentService $sepay): void {
    $this->info('Đã hoàn tất '.$sepay->process().' thanh toán SePay.');
})->purpose('Xử lý thanh toán SePay đã lưu bền vững');

Schedule::command('myfcam:sepay-fulfill')->everyMinute()->withoutOverlapping();

Artisan::command('myfcam:purchase-emails', function (PurchaseEmailService $emails): void {
    $this->info('Resend đã nhận '.$emails->deliverDue().' email xác nhận thanh toán.');
})->purpose('Gửi biên nhận và mã kích hoạt cho các khoản thanh toán đã xác nhận');

Schedule::command('myfcam:purchase-emails')->everyMinute()->withoutOverlapping();
