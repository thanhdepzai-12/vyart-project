<?php

return [
    'desktop_local_gallery' => env('DESKTOP_PHOTO_LOCAL_ENABLED', false),

    'disks' => [
        'public' => env('PHOTOBOOTH_PUBLIC_DISK', env('R2_ACCESS_KEY_ID') ? 'r2_public' : 'public'),
        'private' => env('PHOTOBOOTH_PRIVATE_DISK', (env('R2_PRIVATE_ACCESS_KEY_ID') || env('R2_ACCESS_KEY_ID')) ? 'r2_private' : 'local'),
        'new_results_on_desktop_r2' => (bool) env('PHOTOBOOTH_RESULTS_ON_DESKTOP_R2', false),
    ],

    'paths' => [
        'frames' => 'photobooth/frames',
        'thumbnails' => 'photobooth/thumbnails',
        'results' => 'photobooth/results',
    ],

    'public_url' => rtrim((string) env('PHOTOBOOTH_PUBLIC_URL', rtrim((string) env('APP_URL', 'http://localhost:8000'), '/').'/api/v1/photobooth/assets'), '/'),

    'limits' => [
        'max_frame_size_mb' => (int) env('PHOTOBOOTH_MAX_FRAME_SIZE_MB', 10),
        'max_photo_size_mb' => (int) env('PHOTOBOOTH_MAX_PHOTO_SIZE_MB', 15),
        'max_canvas_width' => (int) env('PHOTOBOOTH_MAX_CANVAS_WIDTH', 4000),
        'max_canvas_height' => (int) env('PHOTOBOOTH_MAX_CANVAS_HEIGHT', 6000),
        'presigned_url_ttl_minutes' => (int) env('PHOTOBOOTH_PRESIGNED_URL_TTL', 15),
        'default_countdown_seconds' => (int) env('PHOTOBOOTH_DEFAULT_COUNTDOWN', 3),
        'allow_guest_sessions' => (bool) env('PHOTOBOOTH_ALLOW_GUEST_SESSIONS', true),
        'session_rate_limit_per_minute' => (int) env('PHOTOBOOTH_SESSION_RATE_LIMIT', 30),
    ],
];
