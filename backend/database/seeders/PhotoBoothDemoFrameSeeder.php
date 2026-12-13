<?php

namespace Database\Seeders;

use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothFrameCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/**
 * Generates crisp transparent PNG demo frames (only for local development preview).
 * First 3 sort_order frames serve as the 3 layout picks (4-Cut, Grid 2x2, Couple 2-Cut),
 * while additional themed 4-cut frames populate the 5-per-row frame picker on /photobooth/result.
 */
class PhotoBoothDemoFrameSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            return;
        }

        $this->call(PhotoBoothSeeder::class);

        $diskName = (string) config('photobooth.disks.public', 'public');
        $vertical4Slots = [
            ['id' => 1, 'captureIndex' => 0, 'x' => 100, 'y' => 120, 'width' => 1000, 'height' => 750, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 2, 'captureIndex' => 1, 'x' => 100, 'y' => 930, 'width' => 1000, 'height' => 750, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 3, 'captureIndex' => 2, 'x' => 100, 'y' => 1740, 'width' => 1000, 'height' => 750, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 4, 'captureIndex' => 3, 'x' => 100, 'y' => 2550, 'width' => 1000, 'height' => 750, 'rotation' => 0, 'fit' => 'cover'],
        ];
        $grid2x2Slots = [
            ['id' => 1, 'captureIndex' => 0, 'x' => 90, 'y' => 110, 'width' => 680, 'height' => 860, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 2, 'captureIndex' => 1, 'x' => 830, 'y' => 110, 'width' => 680, 'height' => 860, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 3, 'captureIndex' => 2, 'x' => 90, 'y' => 1030, 'width' => 680, 'height' => 860, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 4, 'captureIndex' => 3, 'x' => 830, 'y' => 1030, 'width' => 680, 'height' => 860, 'rotation' => 0, 'fit' => 'cover'],
        ];
        $couple2Slots = [
            ['id' => 1, 'captureIndex' => 0, 'x' => 100, 'y' => 110, 'width' => 1000, 'height' => 720, 'rotation' => 0, 'fit' => 'cover'],
            ['id' => 2, 'captureIndex' => 1, 'x' => 100, 'y' => 900, 'width' => 1000, 'height' => 720, 'rotation' => 0, 'fit' => 'cover'],
        ];

        $framesSpec = [
            // === Top 3 primary layout picks (displayed on /photobooth & Studio) ===
            [
                'category_slug' => 'classic',
                'name' => 'Classic White 4-Cut',
                'slug' => 'seoul-darkroom-4-cut',
                'description' => 'Khung 4 ảnh dọc nền trắng viền vàng kim tinh tế.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [255, 255, 255],
                'border' => [212, 175, 55],
                'text' => [24, 46, 34],
                'is_featured' => true,
                'sort_order' => 1,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'minimalist',
                'name' => 'Minimal Grid 2x2',
                'slug' => 'minimal-white-grid-2x2',
                'description' => 'Khung trắng lưới 2x2 hiện đại gồm 4 ô ảnh cân đối.',
                'width' => 1600,
                'height' => 2200,
                'bg' => [255, 255, 255],
                'border' => [212, 175, 55],
                'text' => [24, 46, 34],
                'is_featured' => true,
                'sort_order' => 2,
                'slots' => $grid2x2Slots,
            ],
            [
                'category_slug' => 'couple',
                'name' => 'Couple White 2-Cut',
                'slug' => 'couple-duo-2-cut',
                'description' => 'Khung trắng 2 ảnh khổ lớn cho cặp đôi hoặc bạn thân.',
                'width' => 1200,
                'height' => 1900,
                'bg' => [255, 255, 255],
                'border' => [212, 175, 55],
                'text' => [24, 46, 34],
                'is_featured' => true,
                'sort_order' => 3,
                'slots' => $couple2Slots,
            ],

            // === Themed 4-shot frames for the 5-per-row Result Frame Picker ===
            [
                'category_slug' => 'korean-style',
                'name' => 'Soft Pink Pastel',
                'slug' => 'soft-pink-pastel-4-cut',
                'description' => 'Tông hồng phấn dịu nhẹ phong cách Photo Booth Hàn Quốc.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [255, 236, 242],
                'border' => [232, 134, 168],
                'text' => [156, 56, 94],
                'is_featured' => false,
                'sort_order' => 4,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'vintage',
                'name' => 'Vintage Cream Film',
                'slug' => 'vintage-cream-film-4-cut',
                'description' => 'Giấy kem ấm áp gợi cảm giác ảnh phim cổ điển.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [247, 241, 227],
                'border' => [166, 124, 78],
                'text' => [92, 64, 38],
                'is_featured' => false,
                'sort_order' => 5,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'korean-style',
                'name' => 'Sky Blue Check',
                'slug' => 'sky-blue-check-4-cut',
                'description' => 'Xanh thiên thanh tươi mát trẻ trung.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [232, 244, 255],
                'border' => [88, 152, 214],
                'text' => [34, 82, 132],
                'is_featured' => false,
                'sort_order' => 6,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'tet',
                'name' => 'Tết Đỏ Vàng',
                'slug' => 'tet-do-vang-4-cut',
                'description' => 'Sắc đỏ son và viền vàng chúc mừng năm mới.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [178, 34, 34],
                'border' => [240, 200, 72],
                'text' => [255, 236, 170],
                'is_featured' => false,
                'sort_order' => 7,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'birthday',
                'name' => 'Happy Birthday',
                'slug' => 'happy-birthday-4-cut',
                'description' => 'Khung tiệc sinh nhật rực rỡ ánh vàng kem.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [255, 250, 230],
                'border' => [232, 168, 42],
                'text' => [146, 92, 16],
                'is_featured' => false,
                'sort_order' => 8,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'christmas',
                'name' => 'Noel Mint Pine',
                'slug' => 'noel-mint-pine-4-cut',
                'description' => 'Sắc xanh thông Giáng Sinh kết hợp viền đỏ ấm.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [232, 246, 238],
                'border' => [196, 52, 52],
                'text' => [24, 96, 56],
                'is_featured' => false,
                'sort_order' => 9,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'minimalist',
                'name' => 'Matcha Mint 4-Cut',
                'slug' => 'matcha-mint-4-cut',
                'description' => 'Xanh matcha thanh mát phong cách MYFCam.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [226, 242, 232],
                'border' => [39, 174, 96],
                'text' => [18, 72, 42],
                'is_featured' => false,
                'sort_order' => 10,
                'slots' => $vertical4Slots,
            ],
            [
                'category_slug' => 'custom',
                'name' => 'MYFCam Signature Gold',
                'slug' => 'myfcam-signature-gold-4-cut',
                'description' => 'Phiên bản đặc trưng MYFCam nền xanh ngọc đậm viền vàng.',
                'width' => 1200,
                'height' => 3600,
                'bg' => [14, 34, 24],
                'border' => [212, 175, 55],
                'text' => [212, 175, 55],
                'is_featured' => false,
                'sort_order' => 11,
                'slots' => $vertical4Slots,
            ],
        ];

        // Deactivate legacy duplicate demo frame
        PhotoBoothFrame::query()
            ->where('slug', 'myfcam-classic-gold-4-cut')
            ->update(['is_active' => false]);

        foreach ($framesSpec as $spec) {
            $category = PhotoBoothFrameCategory::query()->where('slug', $spec['category_slug'])->first();
            if (! $category) {
                continue;
            }

            $objectKey = 'photobooth/frames/'.$spec['slug'].'.png';
            $pngBinary = $this->renderTransparentFramePng(
                $spec['width'],
                $spec['height'],
                $spec['bg'],
                $spec['border'],
                $spec['text'],
                $spec['slots'],
                $spec['name'],
            );
            Storage::disk($diskName)->put($objectKey, $pngBinary, ['visibility' => 'public']);

            PhotoBoothFrame::query()->updateOrCreate(
                ['slug' => $spec['slug']],
                [
                    'category_id' => $category->id,
                    'name' => $spec['name'],
                    'description' => $spec['description'],
                    'frame_object_key' => $objectKey,
                    'thumbnail_object_key' => $objectKey,
                    'canvas_width' => $spec['width'],
                    'canvas_height' => $spec['height'],
                    'photo_count' => count($spec['slots']),
                    'layout_config' => [
                        'canvas' => ['width' => $spec['width'], 'height' => $spec['height']],
                        'photoCount' => count($spec['slots']),
                        'slots' => $spec['slots'],
                    ],
                    'is_featured' => $spec['is_featured'],
                    'is_active' => true,
                    'sort_order' => $spec['sort_order'],
                ],
            );
        }
    }

    private function renderTransparentFramePng(
        int $width,
        int $height,
        array $bgRgb,
        array $borderRgb,
        array $textRgb,
        array $slots,
        string $title,
    ): string {
        $img = imagecreatetruecolor($width, $height);
        imagesavealpha($img, true);
        imagealphablending($img, false);

        $bg = imagecolorallocatealpha($img, $bgRgb[0], $bgRgb[1], $bgRgb[2], 0);
        $border = imagecolorallocatealpha($img, $borderRgb[0], $borderRgb[1], $borderRgb[2], 0);
        $textColor = imagecolorallocatealpha($img, $textRgb[0], $textRgb[1], $textRgb[2], 0);
        $transparent = imagecolorallocatealpha($img, 0, 0, 0, 127);

        imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $bg);

        for ($t = 0; $t < 8; $t++) {
            imagerectangle($img, 18 + $t, 18 + $t, $width - 19 - $t, $height - 19 - $t, $border);
        }

        foreach ($slots as $slot) {
            $x1 = (int) $slot['x'];
            $y1 = (int) $slot['y'];
            $x2 = $x1 + (int) $slot['width'] - 1;
            $y2 = $y1 + (int) $slot['height'] - 1;

            imagefilledrectangle($img, $x1, $y1, $x2, $y2, $transparent);

            for ($t = 1; $t <= 4; $t++) {
                imagerectangle($img, $x1 - $t, $y1 - $t, $x2 + $t, $y2 + $t, $border);
            }
        }

        imagestring($img, 5, (int) ($width / 2) - 96, $height - 140, 'MYFCAM PHOTO BOOTH', $textColor);
        imagestring($img, 4, (int) ($width / 2) - 82, $height - 96, strtoupper(substr($title, 0, 24)), $border);

        ob_start();
        imagepng($img);
        $data = (string) ob_get_clean();
        imagedestroy($img);

        return $data;
    }
}
