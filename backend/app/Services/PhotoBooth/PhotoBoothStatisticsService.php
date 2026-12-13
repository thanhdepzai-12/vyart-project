<?php

namespace App\Services\PhotoBooth;

use App\Models\PhotoBoothFrame;
use App\Models\User;
use App\Repositories\PhotoBooth\PhotoBoothStatisticsRepository;
use Illuminate\Support\Facades\Gate;

class PhotoBoothStatisticsService
{
    public function __construct(
        private readonly PhotoBoothStatisticsRepository $statistics,
    ) {}

    public function getOverview(User $actor, string $period = 'month'): array
    {
        Gate::forUser($actor)->authorize('viewStatistics', PhotoBoothFrame::class);

        $normalizedPeriod = in_array($period, ['day', 'month', 'year'], true) ? $period : 'month';

        return array_merge(
            $this->statistics->summary(),
            [
                'period' => $normalizedPeriod,
                'usage_series' => $this->statistics->usageSeries($normalizedPeriod),
                'top_frames' => $this->statistics->topFrames(8),
            ],
        );
    }
}
