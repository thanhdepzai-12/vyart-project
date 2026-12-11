<?php

use App\Http\Controllers\Api\V1\Payments\SepayController;
use Illuminate\Support\Facades\Route;

Route::prefix('sepay')->group(function (): void {
    Route::post('webhooks/{connection}/{channel?}', [SepayController::class, 'webhook'])
        ->whereUuid('connection')->whereIn('channel', ['test']);
    Route::post('internal/booth', [SepayController::class, 'booth']);
    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('{scope}/settings', [SepayController::class, 'settings'])->whereIn('scope', ['platform', 'booth']);
        Route::get('{scope}/orders', [SepayController::class, 'orders'])->whereIn('scope', ['platform', 'booth']);
        Route::get('{scope}/diagnostic/{reference}', [SepayController::class, 'diagnostic'])
            ->whereIn('scope', ['platform', 'booth'])->where('reference', 'MFC[A-Z0-9]{12}');
        Route::post('{scope}/settings/{action}', [SepayController::class, 'update'])
            ->whereIn('scope', ['platform', 'booth'])->whereIn('action', [
                'send-email-code', 'verify-email-code', 'propose', 'reveal-keys', 'resend', 'approve', 'activate', 'pause', 'revoke', 'diagnostic',
            ])
            ->middleware('throttle:sepay-config');
    });
});
