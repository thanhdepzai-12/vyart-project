<?php

use App\Http\Controllers\Api\V1\Auth\AuthController;
use App\Http\Controllers\Api\V1\Auth\GoogleAuthController;
use App\Http\Controllers\Api\V1\Auth\ProfileController;
use App\Http\Controllers\Api\V1\Auth\AdminUserController;
use Illuminate\Support\Facades\Route;

Route::prefix('api/v1')->group(function (): void {
    Route::prefix('auth')->group(function (): void {
        Route::post('register', [AuthController::class, 'register'])->middleware('throttle:identity');
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:identity');
        Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:identity');
        Route::post('verify-password-reset-code', [AuthController::class, 'verifyPasswordResetCode'])->middleware('throttle:identity');
        Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:identity');

        Route::get('google/redirect', [GoogleAuthController::class, 'redirect'])->middleware('throttle:30,1');
        Route::get('google/callback', [GoogleAuthController::class, 'callback'])->middleware('throttle:30,1');

        Route::middleware('auth:web')->group(function (): void {
            Route::post('logout', [AuthController::class, 'logout']);
            Route::put('password', [AuthController::class, 'updatePassword'])->middleware('throttle:identity');
        });
    });

    Route::middleware('auth:web')->group(function (): void {
        Route::get('profile', [ProfileController::class, 'show']);
        Route::patch('profile', [ProfileController::class, 'update']);
        Route::get('admin/users', [AdminUserController::class, 'index'])->middleware('can:customers.view');
        Route::put('admin/users/{userId}/admin', [AdminUserController::class, 'grantAdmin'])
            ->whereNumber('userId')->middleware('can:admin.grant');
    });
});
