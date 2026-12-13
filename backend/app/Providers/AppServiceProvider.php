<?php

namespace App\Providers;

use App\Enums\UserRole;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use App\Services\Catalog\CatalogCacheService;
use Illuminate\Auth\EloquentUserProvider;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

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
        Auth::provider('active-users', function ($app, array $config): EloquentUserProvider {
            return (new EloquentUserProvider($app['hash'], $config['model']))->withQuery(
                function ($query) use ($app): void {
                    $request = $app['request'];
                    $version = $request->hasSession() ? $request->session()->get('account_session_version') : null;
                    $query->whereNull('disabled_at')->whereIn('role', array_column(UserRole::cases(), 'value'))
                        ->where(fn ($accounts) => $accounts->whereNull('session_version')
                            ->when(is_string($version), fn ($active) => $active->orWhere('session_version', $version)));
                },
            );
        });
        Sanctum::authenticateAccessTokensUsing(fn ($token, bool $valid): bool => $valid
            && $token->tokenable instanceof User && $token->tokenable->canSignIn());

        $invalidateCatalog = static function (): void {
            app(CatalogCacheService::class)->bumpVersion();
        };
        foreach ([Product::class, ProductImage::class, Category::class, Brand::class] as $modelClass) {
            $modelClass::saved($invalidateCatalog);
            $modelClass::deleted($invalidateCatalog);
        }
        Product::restored($invalidateCatalog);
        foreach (['catalog.manage', 'inventory.manage', 'sales.manage', 'payments.verify', 'rentals.manage', 'software.manage', 'customers.view', 'photobooth.manage'] as $permission) {
            Gate::define($permission, fn (User $user): bool => $user->isAdmin());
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
