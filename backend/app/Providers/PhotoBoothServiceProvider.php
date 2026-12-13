<?php

namespace App\Providers;

use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothPhoto;
use App\Policies\PhotoBoothFramePolicy;
use App\Policies\PhotoBoothPhotoPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class PhotoBoothServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(base_path('config/photobooth.php'), 'photobooth');
    }

    public function boot(): void
    {
        $this->registerR2DisksIfMissing();
        $this->registerPolicies();
        $this->registerRateLimiters();
        $this->registerRoutes();
    }

    private function registerR2DisksIfMissing(): void
    {
        $disks = config('filesystems.disks', []);

        if (! isset($disks['r2_public'])) {
            config([
                'filesystems.disks.r2_public' => [
                    'driver' => 's3',
                    'key' => env('R2_ACCESS_KEY_ID'),
                    'secret' => env('R2_SECRET_ACCESS_KEY'),
                    'region' => 'auto',
                    'bucket' => env('R2_PUBLIC_BUCKET'),
                    'url' => env('R2_PUBLIC_URL'),
                    'endpoint' => env('R2_ENDPOINT'),
                    'use_path_style_endpoint' => false,
                    'visibility' => 'public',
                    'throw' => false,
                    'report' => false,
                ],
            ]);
        }

        if (! isset($disks['r2_private'])) {
            config([
                'filesystems.disks.r2_private' => [
                    'driver' => 's3',
                    'key' => env('R2_ACCESS_KEY_ID'),
                    'secret' => env('R2_SECRET_ACCESS_KEY'),
                    'region' => 'auto',
                    'bucket' => env('R2_PRIVATE_BUCKET'),
                    'endpoint' => env('R2_ENDPOINT'),
                    'use_path_style_endpoint' => false,
                    'visibility' => 'private',
                    'throw' => false,
                    'report' => false,
                ],
            ]);
        }
    }

    private function registerPolicies(): void
    {
        Gate::policy(PhotoBoothFrame::class, PhotoBoothFramePolicy::class);
        Gate::policy(PhotoBoothPhoto::class, PhotoBoothPhotoPolicy::class);
    }

    private function registerRateLimiters(): void
    {
        RateLimiter::for('photobooth-sessions', function (Request $request): Limit {
            $perMinute = (int) config('photobooth.limits.session_rate_limit_per_minute', 30);

            return Limit::perMinute(max(5, $perMinute))
                ->by((string) ($request->user('sanctum')?->id ?: $request->ip()));
        });
    }

    private function registerRoutes(): void
    {
        Route::middleware('api')
            ->prefix('api/v1')
            ->group(base_path('routes/photobooth.php'));
    }
}
