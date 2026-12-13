<?php

use App\Http\Controllers\Api\V1\Rentals\RentalController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('rentals', [RentalController::class, 'index']);
    Route::post('rentals/{id}/cancel', [RentalController::class, 'cancel'])->whereNumber('id');
    Route::middleware('can:rentals.manage')->group(function (): void {
        Route::patch('admin/rentals/{id}/status', [RentalController::class, 'status'])->whereNumber('id');
        Route::patch('admin/products/{product}/units/{unit}/maintenance', [RentalController::class, 'maintenance'])
            ->whereNumber(['product', 'unit']);
    });
    Route::get('admin/rentals', [RentalController::class, 'adminIndex'])->middleware('can:rentals.review');
    Route::post('admin/rentals/{id}/payment', [RentalController::class, 'markPaid'])->whereNumber('id')->middleware('can:payments.verify');
});
