<?php

namespace App\Services\PhotoBooth;

use App\Models\PhotoBoothFrame;
use App\Models\User;
use App\Repositories\PhotoBooth\PhotoBoothSettingRepository;
use Illuminate\Support\Facades\Gate;

class PhotoBoothSettingService
{
    public function __construct(
        private readonly PhotoBoothSettingRepository $settings,
    ) {}

    public function getLimits(): array
    {
        $defaults = config('photobooth.limits', []);
        $stored = $this->settings->allKeyValues();

        return [
            'max_frame_size_mb' => (int) ($stored['max_frame_size_mb'] ?? $defaults['max_frame_size_mb'] ?? 10),
            'max_photo_size_mb' => (int) ($stored['max_photo_size_mb'] ?? $defaults['max_photo_size_mb'] ?? 15),
            'max_canvas_width' => (int) ($stored['max_canvas_width'] ?? $defaults['max_canvas_width'] ?? 4000),
            'max_canvas_height' => (int) ($stored['max_canvas_height'] ?? $defaults['max_canvas_height'] ?? 6000),
            'presigned_url_ttl_minutes' => (int) ($stored['presigned_url_ttl_minutes'] ?? $defaults['presigned_url_ttl_minutes'] ?? 15),
            'default_countdown_seconds' => (int) ($stored['default_countdown_seconds'] ?? $defaults['default_countdown_seconds'] ?? 3),
            'allow_guest_sessions' => (bool) ($stored['allow_guest_sessions'] ?? $defaults['allow_guest_sessions'] ?? true),
        ];
    }

    public function update(User $actor, array $validated): array
    {
        Gate::forUser($actor)->authorize('manageSettings', PhotoBoothFrame::class);

        $allowedKeys = [
            'max_frame_size_mb',
            'max_photo_size_mb',
            'max_canvas_width',
            'max_canvas_height',
            'presigned_url_ttl_minutes',
            'default_countdown_seconds',
            'allow_guest_sessions',
        ];

        $toSave = [];
        foreach ($allowedKeys as $key) {
            if (array_key_exists($key, $validated)) {
                $toSave[$key] = $validated[$key];
            }
        }

        if ($toSave !== []) {
            $this->settings->upsertMany($toSave);
        }

        return $this->getLimits();
    }
}
