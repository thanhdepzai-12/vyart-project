<?php

use App\Http\Controllers\Api\V1\PhotoBooth\AdminFrameCategoryController;
use App\Http\Controllers\Api\V1\PhotoBooth\AdminFrameController;
use App\Http\Controllers\Api\V1\PhotoBooth\AdminSettingsController;
use App\Http\Controllers\Api\V1\PhotoBooth\AdminStatisticsController;
use App\Http\Controllers\Api\V1\PhotoBooth\CustomerPhotoController;
use App\Http\Controllers\Api\V1\PhotoBooth\PublicPhotoBoothController;
use Illuminate\Support\Facades\Route;

// Public Photo Booth Storefront API
Route::prefix('photobooth')->group(function (): void {
    Route::get('categories', [PublicPhotoBoothController::class, 'categories'])
        ->name('api.v1.photobooth.categories');
    Route::get('frames', [PublicPhotoBoothController::class, 'frames'])
        ->name('api.v1.photobooth.frames.index');
    Route::get('frames/{slug}', [PublicPhotoBoothController::class, 'showFrame'])
        ->name('api.v1.photobooth.frames.show');
    Route::post('sessions', [PublicPhotoBoothController::class, 'startSession'])
        ->middleware('throttle:photobooth-sessions')
        ->name('api.v1.photobooth.sessions.store');
    Route::patch('sessions/{id}/complete', [PublicPhotoBoothController::class, 'completeSession'])
        ->whereNumber('id')
        ->name('api.v1.photobooth.sessions.complete');
    Route::get('assets/{path}', [PublicPhotoBoothController::class, 'publicAsset'])
        ->where('path', '.*')
        ->name('api.v1.photobooth.assets');
});

// Customer Authenticated Photo Booth API
Route::middleware('auth:sanctum')->group(function (): void {
    Route::post('photobooth/sessions/{id}/photos', [CustomerPhotoController::class, 'store'])
        ->whereNumber('id')
        ->name('api.v1.photobooth.sessions.photos.store');

    Route::prefix('profile/photos')->group(function (): void {
        Route::get('/', [CustomerPhotoController::class, 'index'])
            ->name('api.v1.profile.photos.index');
        Route::get('{id}', [CustomerPhotoController::class, 'show'])
            ->whereNumber('id')
            ->name('api.v1.profile.photos.show');
        Route::get('{id}/download', [CustomerPhotoController::class, 'download'])
            ->whereNumber('id')
            ->name('api.v1.profile.photos.download');
        Route::delete('{id}', [CustomerPhotoController::class, 'destroy'])
            ->whereNumber('id')
            ->name('api.v1.profile.photos.destroy');
    });

    // Admin & Staff Photo Booth Management API
    Route::prefix('admin/photobooth')->group(function (): void {
        Route::get('frames', [AdminFrameController::class, 'index'])
            ->name('api.v1.admin.photobooth.frames.index');
        Route::post('frames', [AdminFrameController::class, 'store'])
            ->name('api.v1.admin.photobooth.frames.store');
        Route::get('frames/{id}', [AdminFrameController::class, 'show'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.frames.show');
        Route::put('frames/{id}', [AdminFrameController::class, 'update'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.frames.update');
        Route::delete('frames/{id}', [AdminFrameController::class, 'destroy'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.frames.destroy');
        Route::patch('frames/{id}/status', [AdminFrameController::class, 'toggleStatus'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.frames.status');
        Route::post('frames/{id}/duplicate', [AdminFrameController::class, 'duplicate'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.frames.duplicate');

        Route::get('categories', [AdminFrameCategoryController::class, 'index'])
            ->name('api.v1.admin.photobooth.categories.index');
        Route::post('categories', [AdminFrameCategoryController::class, 'store'])
            ->name('api.v1.admin.photobooth.categories.store');
        Route::put('categories/{id}', [AdminFrameCategoryController::class, 'update'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.categories.update');
        Route::delete('categories/{id}', [AdminFrameCategoryController::class, 'destroy'])
            ->whereNumber('id')
            ->name('api.v1.admin.photobooth.categories.destroy');

        Route::get('statistics', [AdminStatisticsController::class, 'index'])
            ->name('api.v1.admin.photobooth.statistics');

        Route::get('settings', [AdminSettingsController::class, 'show'])
            ->name('api.v1.admin.photobooth.settings.show');
        Route::put('settings', [AdminSettingsController::class, 'update'])
            ->name('api.v1.admin.photobooth.settings.update');
    });
});
