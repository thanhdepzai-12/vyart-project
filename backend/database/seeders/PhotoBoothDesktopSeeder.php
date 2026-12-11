<?php

namespace Database\Seeders;

use App\Models\SoftwareProduct;
use Illuminate\Database\Seeder;

class PhotoBoothDesktopSeeder extends Seeder
{
    public function run(): void
    {
        $product = SoftwareProduct::firstOrCreate(['slug' => 'myfcam-photobooth-desktop'], [
            'name' => 'MYFCam Photo Booth Desktop',
            'description' => 'Ứng dụng Photo Booth dành cho Windows.',
            'is_active' => true,
        ]);

        $defaults = [
            [
                'kind' => 'free',
                'name' => 'Gói dùng thử',
                'description' => 'Dùng thử kích hoạt Access Key hoàn toàn miễn phí.',
                'price' => 0,
                'duration_days' => null,
                'features' => [
                    'Cấp Access Key miễn phí ngay trong Hồ sơ',
                    'Không cần thanh toán, nhận mã tức thì',
                ],
                'is_active' => true,
                'allow_photo_storage' => true,
            ],
            [
                'kind' => 'monthly',
                'name' => 'Gói 1 tháng',
                'description' => 'Access Key sử dụng đầy đủ tính năng trong 30 ngày.',
                'price' => 10000,
                'duration_days' => 30,
                'features' => [
                    'Tự động sinh Access Key sau khi thanh toán QR SePay',
                    'Thời hạn sử dụng 30 ngày (1 tháng)',
                    'Lưu lịch sử giao dịch và quản lý Access Key trong Hồ sơ',
                ],
                'is_active' => true,
                'allow_photo_storage' => true,
            ],
            [
                'kind' => 'yearly',
                'name' => 'Gói 1 năm',
                'description' => 'Access Key tiết kiệm hơn khi đăng ký trọn 1 năm.',
                'price' => 100000,
                'duration_days' => 365,
                'features' => [
                    'Tự động sinh Access Key sau khi thanh toán QR SePay',
                    'Thời hạn sử dụng 365 ngày (tiết kiệm 20.000 ₫)',
                    'Lưu lịch sử giao dịch và quản lý Access Key trong Hồ sơ',
                ],
                'is_active' => true,
                'allow_photo_storage' => true,
            ],
        ];

        foreach ($defaults as $plan) {
            $existing = $product->plans()->where('kind', $plan['kind'])->first();
            if ($existing) {
                $existing->update($plan);
            } else {
                $product->plans()->create($plan);
            }
        }
    }
}
