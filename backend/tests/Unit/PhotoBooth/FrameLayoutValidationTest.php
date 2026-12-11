<?php

namespace Tests\Unit\PhotoBooth;

use App\Repositories\PhotoBooth\FrameRepository;
use App\Services\PhotoBooth\FrameService;
use App\Services\PhotoBooth\PhotoBoothSettingService;
use App\Services\PhotoBooth\PhotoBoothStorageService;
use Illuminate\Validation\ValidationException;
use Mockery;
use Tests\TestCase;

class FrameLayoutValidationTest extends TestCase
{
    public function test_it_normalizes_slots_and_syncs_photo_count_from_capture_indices(): void
    {
        $service = new FrameService(
            Mockery::mock(FrameRepository::class),
            Mockery::mock(PhotoBoothStorageService::class),
            Mockery::mock(PhotoBoothSettingService::class),
        );

        $normalized = $service->validateAndNormalizeLayout([
            'slots' => [
                ['id' => 1, 'captureIndex' => 0, 'x' => 100.4, 'y' => 100.6, 'width' => 1000, 'height' => 750, 'rotation' => 0, 'fit' => 'cover'],
                ['id' => 2, 'captureIndex' => 2, 'x' => 100, 'y' => 950, 'width' => 1000, 'height' => 750, 'rotation' => -5.5, 'fit' => 'contain'],
            ],
        ], 1200, 3600, ['max_canvas_width' => 4000, 'max_canvas_height' => 6000]);

        $this->assertSame(1200, $normalized['canvas']['width']);
        $this->assertSame(3600, $normalized['canvas']['height']);
        $this->assertSame(3, $normalized['photoCount']);
        $this->assertSame(100, $normalized['slots'][0]['x']);
        $this->assertSame(101, $normalized['slots'][0]['y']);
        $this->assertSame('contain', $normalized['slots'][1]['fit']);
    }

    public function test_it_rejects_empty_slots_or_invalid_rotation(): void
    {
        $service = new FrameService(
            Mockery::mock(FrameRepository::class),
            Mockery::mock(PhotoBoothStorageService::class),
            Mockery::mock(PhotoBoothSettingService::class),
        );

        $this->expectException(ValidationException::class);

        $service->validateAndNormalizeLayout([
            'slots' => [
                ['id' => 1, 'captureIndex' => 0, 'x' => 100, 'y' => 100, 'width' => 500, 'height' => 500, 'rotation' => 999],
            ],
        ], 1200, 3600, ['max_canvas_width' => 4000, 'max_canvas_height' => 6000]);
    }
}
