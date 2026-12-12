<?php

namespace App\Providers;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use App\Services\AdminDashboard\AdminPermissionService;
use App\Services\Catalog\CatalogCacheService;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(CatalogCacheService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $invalidateCatalog = static function (): void {
            app(CatalogCacheService::class)->bumpVersion();
        };
        foreach ([Product::class, ProductImage::class, Category::class, Brand::class] as $modelClass) {
            $modelClass::saved($invalidateCatalog);
            $modelClass::deleted($invalidateCatalog);
        }
        Product::restored($invalidateCatalog);
        foreach (['catalog.manage', 'inventory.manage', 'sales.manage', 'payments.verify', 'rentals.manage', 'software.manage', 'customers.view', 'photobooth.manage'] as $permission) {
            Gate::define($permission, fn (User $user): bool => app(AdminPermissionService::class)->hasPermission($user, $permission));
        }
        Gate::define('catalog.operate', fn (User $user): bool => $user->can('catalog.manage') || $user->can('inventory.manage'));
        Gate::define('sales.review', fn (User $user): bool => $user->can('sales.manage') || $user->can('payments.verify'));
        Gate::define('admin.grant', fn (User $user): bool => $user->isRootAdmin());
        Gate::define('rentals.review', fn (User $user): bool => $user->can('rentals.manage') || $user->can('payments.verify'));

        RateLimiter::for('identity', function (Request $request): array {
            $email = $request->input('email');
            $emailKey = is_string($email) ? hash('sha256', mb_strtolower(trim($email))) : '';

            return [
                Limit::perMinute(30)->by('identity-ip:'.$request->ip()),
                Limit::perMinute(8)->by('identity-account:'.$request->ip().':'.$emailKey),
            ];
        });

        RateLimiter::for('sepay-config', fn (Request $request): array => [
            Limit::perHour(24)->by('sepay-account:'.$request->user()?->id),
            Limit::perHour(70)->by('sepay-ip:'.$request->ip()),
        ]);

        ResetPassword::createUrlUsing(fn (User $user, string $token): string => rtrim(config('app.frontend_url'), '/')
            .'/login?'.http_build_query(['reset' => $token, 'email' => $user->email]));
    }
}
