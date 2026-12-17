<?php

use App\Http\Controllers\Api\V1\Catalog\CategoryController;
use App\Http\Controllers\Api\V1\ContactController;
use App\Http\Controllers\Api\V1\PhotoBooth\DesktopPhotoController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('categories', [CategoryController::class, 'index'])->name('api.v1.categories.index');
    Route::post('contact', [ContactController::class, 'send'])
        ->middleware('throttle:10,1')
        ->name('api.v1.contact.send');
    require __DIR__.'/catalog.php';
    require __DIR__.'/sales.php';
    require __DIR__.'/software.php';
    require __DIR__.'/sepay.php';

    Route::prefix('desktop/photos')->middleware('throttle:60,1')->group(function (): void {
        Route::get('/', [DesktopPhotoController::class, 'index']);
        Route::post('/', [DesktopPhotoController::class, 'store']);
        Route::get('{id}/download', [DesktopPhotoController::class, 'download'])->whereNumber('id');
        Route::delete('{id}', [DesktopPhotoController::class, 'destroy'])->whereNumber('id');
    });
});
