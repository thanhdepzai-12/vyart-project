<?php

use App\Http\Controllers\Api\V1\Software\LicenseController;
use App\Http\Controllers\Api\V1\Software\SoftwareController;
use Illuminate\Support\Facades\Route;

Route::get('software', [SoftwareController::class, 'index']);
Route::get('downloads/software/{id}/file', [SoftwareController::class, 'downloadLocal'])
    ->whereNumber('id')->middleware('signed')->name('software.download.local');
Route::post('licenses/verify', [LicenseController::class, 'verify'])->middleware('throttle:30,1');
Route::post('licenses/desktop-pin/verify', [LicenseController::class, 'verifyDesktopPin'])->middleware('throttle:8,1');

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('software/purchases', [LicenseController::class, 'purchases']);
    Route::post('software/purchases', [LicenseController::class, 'purchase'])->middleware('throttle:15,1');
    Route::get('software/purchases/{id}/payment', [LicenseController::class, 'instructions'])->whereNumber('id');
    Route::post('software/purchases/{id}/desktop-credentials', [LicenseController::class, 'purchaseCredentials'])->whereNumber('id')->middleware('throttle:10,1');
    Route::get('downloads/software', [SoftwareController::class, 'downloads']);
    Route::get('downloads/software/{id}', [SoftwareController::class, 'download'])->whereNumber('id')->middleware('throttle:30,1');
    Route::get('licenses', [LicenseController::class, 'index']);
    Route::get('licenses/desktop-admin', [LicenseController::class, 'desktopAdmin']);
    Route::post('licenses/{id}/key', [LicenseController::class, 'key'])->whereNumber('id')->middleware('throttle:10,1');
    Route::post('licenses/{id}/desktop-credentials', [LicenseController::class, 'desktopCredentials'])->whereNumber('id')->middleware('throttle:10,1');
    Route::put('licenses/{id}/desktop-pin', [LicenseController::class, 'setDesktopPin'])->whereNumber('id')->middleware('throttle:10,1');

    Route::prefix('admin')->group(function (): void {
        Route::middleware('can:software.manage')->group(function (): void {
            Route::get('software', [SoftwareController::class, 'adminIndex']);
            Route::post('software', [SoftwareController::class, 'store']);
            Route::patch('software/{id}', [SoftwareController::class, 'update'])->whereNumber('id');
            Route::post('software/{id}/cover', [SoftwareController::class, 'cover'])->whereNumber('id');
            Route::post('software/plans', [SoftwareController::class, 'createAccessKeyPlan']);
            Route::put('software/{id}/plans', [SoftwareController::class, 'plan'])->whereNumber('id');
            Route::post('software/{id}/plans', [SoftwareController::class, 'plan'])->whereNumber('id');
            Route::patch('software/plans/{planId}', [SoftwareController::class, 'updatePlan'])->whereNumber('planId');
            Route::delete('software/plans/{planId}', [SoftwareController::class, 'deletePlan'])->whereNumber('planId');
            Route::post('software/{id}/releases', [SoftwareController::class, 'release'])->whereNumber('id');
            Route::post('software/{id}/releases/chunks/init', [SoftwareController::class, 'initChunkedRelease'])->whereNumber('id');
            Route::post('software/{id}/releases/chunks/{uploadId}', [SoftwareController::class, 'uploadReleaseChunk'])
                ->whereNumber('id')->where('uploadId', '[A-Za-z0-9\-]{16,64}');
            Route::post('software/{id}/releases/chunks/{uploadId}/complete', [SoftwareController::class, 'completeChunkedRelease'])
                ->whereNumber('id')->where('uploadId', '[A-Za-z0-9\-]{16,64}');
            Route::patch('software/releases/{id}/status', [SoftwareController::class, 'publish'])->whereNumber('id');
            Route::delete('software/releases/{id}', [SoftwareController::class, 'deleteRelease'])->whereNumber('id');
            Route::post('software/releases/purge-orphans', [SoftwareController::class, 'purgeOrphanedReleases']);
            Route::get('licenses', [LicenseController::class, 'adminIndex']);
            Route::post('licenses/{id}/send-key', [LicenseController::class, 'sendKey'])->whereNumber('id');
            Route::post('licenses/{id}/revoke', [LicenseController::class, 'revoke'])->whereNumber('id');
        });
        Route::get('software/purchases', [LicenseController::class, 'adminPurchases'])->middleware('can:payments.verify');
        Route::post('software/purchases/{id}/verify', [LicenseController::class, 'verifyPurchase'])->whereNumber('id')->middleware('can:payments.verify');
    });
});
