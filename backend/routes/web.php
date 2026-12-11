<?php

use App\Http\Controllers\Api\V1\PhotoBooth\CustomerPhotoController;
use App\Http\Controllers\PhotoBooth\DesktopPhotoShareController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

require __DIR__.'/auth.php';

Route::prefix('desktop/share')->middleware(['signed:relative', 'throttle:90,1'])->group(function (): void {
    Route::get('{id}', [DesktopPhotoShareController::class, 'show'])->whereNumber('id')->name('desktop.photos.share');
    Route::get('{id}/image', [DesktopPhotoShareController::class, 'image'])->whereNumber('id')->name('desktop.photos.share.image');
});

Route::get('api/v1/photobooth/exports/{id}/{format}', [CustomerPhotoController::class, 'export'])
    ->whereNumber('id')->whereIn('format', ['png', 'jpeg'])
    ->middleware(['signed:relative', 'throttle:90,1'])->name('profile.photos.export');

Route::get('booth-{kind}/{token}', fn (string $kind, string $token) => redirect('/__booth/booth-'.$kind.'/'.$token))
    ->where(['kind' => 'payment|photos', 'token' => '[a-f0-9]{48}']);

Route::fallback(function (Request $request) {
    abort_if($request->expectsJson() || $request->is('api', 'api/*', 'sanctum', 'sanctum/*', 'desktop', 'desktop/*'), 404);

    $index = public_path('index.html');
    abort_unless(is_file($index), 404);

    return response()->file($index);
});
