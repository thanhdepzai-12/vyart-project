<?php

namespace Database\Seeders;

use App\Models\PhotoBoothFrameCategory;
use App\Repositories\PhotoBooth\FrameRepository;
use App\Services\PhotoBooth\FrameService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;

class PhotoBoothThemeFrameSeeder extends Seeder
{
    public function run(FrameRepository $frames, FrameService $service): void
    {
        $directory = __DIR__.'/data/frame-themes';
        $manifest = json_decode(file_get_contents($directory.'/manifest.json'), true, flags: JSON_THROW_ON_ERROR);
        foreach ($manifest['themes'] as $slug => $name) {
            $category = PhotoBoothFrameCategory::query()->firstOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'is_active' => true, 'sort_order' => 10],
            );

            foreach ($manifest['frames'] as $index => $frame) {
                if ($frame['category'] !== $slug || $frames->existsBySlug($frame['slug'])) {
                    continue;
                }

                $service->installBundledFrame(
                    [
                        'category_id' => $category->id,
                        'name' => $frame['name'],
                        'slug' => $frame['slug'],
                        'layout_config' => $frame['layout_config'] ?? $manifest['layouts'][$frame['layout']],
                        'is_active' => true,
                        'is_featured' => false,
                        'sort_order' => 101 + $index,
                    ],
                    new UploadedFile($directory.'/'.$frame['path'].'.png', $frame['slug'].'.png', 'image/png', null, true),
                    new UploadedFile($directory.'/'.$frame['path'].'.webp', $frame['slug'].'.webp', 'image/webp', null, true),
                );
            }
        }
    }
}
