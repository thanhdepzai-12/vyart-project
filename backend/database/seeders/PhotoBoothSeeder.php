<?php

namespace Database\Seeders;

use App\Models\PhotoBoothFrameCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class PhotoBoothSeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            ['name' => 'Classic', 'description' => 'Khung photostrip cổ điển, thanh lịch và dễ phối ảnh.', 'sort_order' => 1],
            ['name' => 'Vintage', 'description' => 'Phong cách hoài cổ với họa tiết phim nhựa và sắc vàng ấm.', 'sort_order' => 2],
            ['name' => 'Korean Style', 'description' => 'Bố cục 4-cut phong cách Photo Booth Hàn Quốc hiện đại.', 'sort_order' => 3],
            ['name' => 'Couple', 'description' => 'Khung ảnh dành riêng cho các cặp đôi lưu giữ kỷ niệm.', 'sort_order' => 4],
            ['name' => 'Birthday', 'description' => 'Chủ đề sinh nhật rực rỡ dành cho tiệc cùng bạn bè.', 'sort_order' => 5],
            ['name' => 'Christmas', 'description' => 'Không khí Giáng Sinh ấm áp và lễ hội cuối năm.', 'sort_order' => 6],
            ['name' => 'Tết', 'description' => 'Khung ảnh đón xuân mang đậm sắc màu Tết Việt.', 'sort_order' => 7],
            ['name' => 'Minimalist', 'description' => 'Tối giản đường nét, tôn vinh trọn vẹn chủ thể bức ảnh.', 'sort_order' => 8],
            ['name' => 'Custom', 'description' => 'Các mẫu khung thiết kế riêng cho sự kiện và thương hiệu.', 'sort_order' => 9],
        ];

        foreach ($categories as $item) {
            $slug = Str::slug($item['name']);
            PhotoBoothFrameCategory::query()->firstOrCreate(
                ['slug' => $slug],
                [
                    'name' => $item['name'],
                    'description' => $item['description'],
                    'is_active' => true,
                    'sort_order' => $item['sort_order'],
                ],
            );
        }
    }
}
