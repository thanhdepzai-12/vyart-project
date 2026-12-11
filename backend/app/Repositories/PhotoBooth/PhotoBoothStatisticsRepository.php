<?php

namespace App\Repositories\PhotoBooth;

use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothPhoto;
use App\Models\PhotoBoothSession;
use Illuminate\Support\Carbon;

class PhotoBoothStatisticsRepository
{
    public function summary(): array
    {
        $totalSessions = PhotoBoothSession::query()->count();
        $completedSessions = PhotoBoothSession::query()
            ->whereIn('status', [PhotoBoothSession::STATUS_COMPLETED, PhotoBoothSession::STATUS_SAVED])
            ->count();
        $activeFrames = PhotoBoothFrame::query()->where('is_active', true)->count();
        $totalFrames = PhotoBoothFrame::query()->count();
        $savedPhotos = PhotoBoothPhoto::query()->count();
        $storageBytes = (int) PhotoBoothPhoto::query()->sum('file_size');

        return [
            'total_sessions' => $totalSessions,
            'completed_sessions' => $completedSessions,
            'completion_rate' => $totalSessions > 0 ? round(($completedSessions / $totalSessions) * 100, 1) : 0.0,
            'active_frames' => $activeFrames,
            'total_frames' => $totalFrames,
            'saved_photos' => $savedPhotos,
            'storage_bytes' => $storageBytes,
        ];
    }

    public function topFrames(int $limit = 8): array
    {
        return PhotoBoothFrame::query()
            ->withTrashed()
            ->withCount([
                'sessions',
                'sessions as completed_sessions_count' => fn ($q) => $q->whereIn('status', [
                    PhotoBoothSession::STATUS_COMPLETED,
                    PhotoBoothSession::STATUS_SAVED,
                ]),
            ])
            ->orderByDesc('sessions_count')
            ->limit($limit)
            ->get(['id', 'name', 'slug', 'is_active'])
            ->map(fn (PhotoBoothFrame $frame) => [
                'id' => $frame->id,
                'name' => $frame->name,
                'slug' => $frame->slug,
                'is_active' => $frame->is_active,
                'sessions_count' => (int) $frame->sessions_count,
                'completed_sessions_count' => (int) $frame->completed_sessions_count,
            ])
            ->all();
    }

    public function usageSeries(string $period = 'month'): array
    {
        $now = Carbon::now();

        if ($period === 'day') {
            $start = $now->copy()->subDays(13)->startOfDay();
            $buckets = [];
            for ($i = 0; $i < 14; $i++) {
                $day = $start->copy()->addDays($i);
                $buckets[$day->format('Y-m-d')] = [
                    'label' => $day->format('d/m'),
                    'started' => 0,
                    'completed' => 0,
                ];
            }
            $rows = PhotoBoothSession::query()
                ->where('created_at', '>=', $start)
                ->get(['created_at', 'status']);
            foreach ($rows as $row) {
                $key = $row->created_at?->format('Y-m-d');
                if ($key && isset($buckets[$key])) {
                    $buckets[$key]['started']++;
                    if (in_array($row->status, [PhotoBoothSession::STATUS_COMPLETED, PhotoBoothSession::STATUS_SAVED], true)) {
                        $buckets[$key]['completed']++;
                    }
                }
            }

            return array_values($buckets);
        }

        if ($period === 'year') {
            $start = $now->copy()->subYears(4)->startOfYear();
            $buckets = [];
            for ($i = 0; $i < 5; $i++) {
                $year = (string) $start->copy()->addYears($i)->year;
                $buckets[$year] = [
                    'label' => $year,
                    'started' => 0,
                    'completed' => 0,
                ];
            }
            $rows = PhotoBoothSession::query()
                ->where('created_at', '>=', $start)
                ->get(['created_at', 'status']);
            foreach ($rows as $row) {
                $key = $row->created_at?->format('Y');
                if ($key && isset($buckets[$key])) {
                    $buckets[$key]['started']++;
                    if (in_array($row->status, [PhotoBoothSession::STATUS_COMPLETED, PhotoBoothSession::STATUS_SAVED], true)) {
                        $buckets[$key]['completed']++;
                    }
                }
            }

            return array_values($buckets);
        }

        // Default: last 6 months
        $start = $now->copy()->subMonths(5)->startOfMonth();
        $buckets = [];
        for ($i = 0; $i < 6; $i++) {
            $month = $start->copy()->addMonths($i);
            $buckets[$month->format('Y-m')] = [
                'label' => 'T'.$month->format('n/y'),
                'started' => 0,
                'completed' => 0,
            ];
        }
        $rows = PhotoBoothSession::query()
            ->where('created_at', '>=', $start)
            ->get(['created_at', 'status']);
        foreach ($rows as $row) {
            $key = $row->created_at?->format('Y-m');
            if ($key && isset($buckets[$key])) {
                $buckets[$key]['started']++;
                if (in_array($row->status, [PhotoBoothSession::STATUS_COMPLETED, PhotoBoothSession::STATUS_SAVED], true)) {
                    $buckets[$key]['completed']++;
                }
            }
        }

        return array_values($buckets);
    }
}
