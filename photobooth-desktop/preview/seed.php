<?php

use App\Enums\UserRole;
use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwarePurchase;
use App\Models\User;
use App\Services\Software\LicenseService;
use Illuminate\Contracts\Console\Kernel;

$backend = $argv[1];
require $backend.'/vendor/autoload.php';
$app = require $backend.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (getenv('MYFCAM_BOOTH_LAN_FIXTURES') !== 'enabled'
    || config('database.default') !== 'sqlite'
    || basename((string) config('database.connections.sqlite.database')) !== 'booth-lan.sqlite') {
    throw new RuntimeException('Cần cơ sở dữ liệu SQLite riêng của bản thử.');
}

$owner = User::firstOrCreate(['email' => 'booth-owner@example.test'], [
    'name' => 'Chủ cửa hàng thử',
    'password' => getenv('MYFCAM_BOOTH_OWNER_PASSWORD'),
]);
$admin = User::firstOrCreate(['email' => 'booth-admin@example.test'], [
    'name' => 'Quản trị web thử',
    'password' => getenv('MYFCAM_BOOTH_STOREFRONT_PASSWORD'),
]);
$admin->forceFill(['role' => UserRole::Admin])->save();
$product = SoftwareProduct::firstOrCreate(['slug' => 'myfcam-photobooth-desktop'], [
    'name' => 'MYFCam Photo Booth Desktop',
    'description' => 'Bản quyền thử dùng để kết nối và quản trị buồng chụp qua Wi-Fi.',
    'is_active' => true,
]);
$plan = SoftwarePlan::firstOrCreate(['software_product_id' => $product->id, 'kind' => 'lifetime'], [
    'name' => 'Desktop · Bản thử Wi-Fi',
    'price' => 1000,
    'duration_days' => null,
    'device_limit' => 5,
    'is_active' => true,
]);

if (! SoftwarePurchase::where('user_id', $owner->id)->where('software_plan_id', $plan->id)->exists()) {
    $licenses = $app->make(LicenseService::class);
    $purchase = $licenses->purchase($owner->id, $plan->id);
    $licenses->verifyPurchase($purchase->id, $admin->id);
}
