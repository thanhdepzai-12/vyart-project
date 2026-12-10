<?php

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Seeder;

class AdminDashboardSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(PermissionSeeder::class);

        $defaultSettings = [
            ['group' => 'store', 'key' => 'store.name', 'value' => 'MYFCam', 'is_public' => true],
            ['group' => 'store', 'key' => 'store.hotline', 'value' => '0900 000 000', 'is_public' => true],
            ['group' => 'store', 'key' => 'store.email', 'value' => 'support@myfcam.vn', 'is_public' => true],
            ['group' => 'store', 'key' => 'store.address', 'value' => 'TP. Hồ Chí Minh, Việt Nam', 'is_public' => true],
            ['group' => 'payment', 'key' => 'payment.bank_name', 'value' => '', 'is_public' => true],
            ['group' => 'payment', 'key' => 'payment.bank_account_number', 'value' => '', 'is_public' => true],
            ['group' => 'payment', 'key' => 'payment.bank_account_holder', 'value' => '', 'is_public' => true],
            ['group' => 'payment', 'key' => 'payment.transfer_prefix', 'value' => 'MYFCAM', 'is_public' => true],
            ['group' => 'rental', 'key' => 'rental.late_fee_percent_per_day', 'value' => 15, 'is_public' => false],
            ['group' => 'rental', 'key' => 'rental.default_deposit_percent', 'value' => 30, 'is_public' => false],
            ['group' => 'rental', 'key' => 'rental.min_rental_hours', 'value' => 24, 'is_public' => true],
            ['group' => 'inventory', 'key' => 'inventory.low_stock_threshold', 'value' => 5, 'is_public' => false],
            ['group' => 'inventory', 'key' => 'inventory.reservation_hold_minutes', 'value' => 30, 'is_public' => false],
        ];

        foreach ($defaultSettings as $setting) {
            Setting::query()->firstOrCreate(
                ['key' => $setting['key']],
                [
                    'group' => $setting['group'],
                    'value' => $setting['value'],
                    'is_public' => $setting['is_public'],
                ],
            );
        }
    }
}
