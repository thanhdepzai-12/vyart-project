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

        $product->plans()->firstOrCreate(['kind' => 'free'], [
            'name' => 'Miễn phí',
            'price' => 0,
            'duration_days' => null,
            'device_limit' => 1,
            'is_active' => true,
        ]);
    }
}
