<?php

use App\Http\Controllers\Api\V1\AdminDashboard\AdminAuditLogController;
use App\Http\Controllers\Api\V1\AdminDashboard\AdminCatalogMetaController;
use App\Http\Controllers\Api\V1\AdminDashboard\AdminOverviewController;
use App\Http\Controllers\Api\V1\AdminDashboard\AdminReportController;
use App\Http\Controllers\Api\V1\AdminDashboard\AdminStaffController;
use App\Http\Controllers\Api\V1\AdminDashboard\AdminSystemSettingsController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->prefix('admin')->group(function (): void {
    // Real-DB Dashboard Analytics
    Route::get('dashboard/overview', [AdminOverviewController::class, 'overview'])
        ->name('api.v1.admin.dashboard.overview');

    // Staff & Granular Permissions (RBAC)
    Route::get('permissions', [AdminStaffController::class, 'permissions'])
        ->name('api.v1.admin.permissions.index');
    Route::get('staff', [AdminStaffController::class, 'index'])
        ->name('api.v1.admin.staff.index');
    Route::post('staff', [AdminStaffController::class, 'store'])
        ->name('api.v1.admin.staff.store');
    Route::put('staff/{id}/permissions', [AdminStaffController::class, 'updatePermissions'])
        ->whereNumber('id')
        ->name('api.v1.admin.staff.permissions.update');

    // Catalog Metadata (Categories & Brands)
    Route::prefix('catalog')->group(function (): void {
        Route::get('categories', [AdminCatalogMetaController::class, 'categories'])
            ->name('api.v1.admin.catalog.categories.index');
        Route::post('categories', [AdminCatalogMetaController::class, 'storeCategory'])
            ->name('api.v1.admin.catalog.categories.store');
        Route::put('categories/{id}', [AdminCatalogMetaController::class, 'updateCategory'])
            ->whereNumber('id')
            ->name('api.v1.admin.catalog.categories.update');
        Route::delete('categories/{id}', [AdminCatalogMetaController::class, 'destroyCategory'])
            ->whereNumber('id')
            ->name('api.v1.admin.catalog.categories.destroy');

        Route::get('brands', [AdminCatalogMetaController::class, 'brands'])
            ->name('api.v1.admin.catalog.brands.index');
        Route::post('brands', [AdminCatalogMetaController::class, 'storeBrand'])
            ->name('api.v1.admin.catalog.brands.store');
        Route::put('brands/{id}', [AdminCatalogMetaController::class, 'updateBrand'])
            ->whereNumber('id')
            ->name('api.v1.admin.catalog.brands.update');
        Route::delete('brands/{id}', [AdminCatalogMetaController::class, 'destroyBrand'])
            ->whereNumber('id')
            ->name('api.v1.admin.catalog.brands.destroy');
    });

    // Audit Logs
    Route::get('audit-logs', [AdminAuditLogController::class, 'index'])
        ->name('api.v1.admin.audit-logs.index');

    // System Settings
    Route::get('settings', [AdminSystemSettingsController::class, 'index'])
        ->name('api.v1.admin.settings.index');
    Route::put('settings', [AdminSystemSettingsController::class, 'update'])
        ->name('api.v1.admin.settings.update');

    // Backend Reports & Excel (.xlsx) Export
    Route::get('reports/{type}', [AdminReportController::class, 'show'])
        ->name('api.v1.admin.reports.show');
    Route::get('reports/{type}/export', [AdminReportController::class, 'export'])
        ->name('api.v1.admin.reports.export');
});
