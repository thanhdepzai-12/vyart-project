<?php

use App\Http\Controllers\Api\V1\Auth\ShippingAddressController;
use App\Http\Controllers\Api\V1\Sales\CartController;
use App\Http\Controllers\Api\V1\Sales\CheckoutDiscountController;
use App\Http\Controllers\Api\V1\Sales\OrderController;
use App\Http\Controllers\Api\V1\Sales\PaymentController;
use Illuminate\Support\Facades\Route;

Route::get('payments/options', [PaymentController::class, 'options']);

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('profile/addresses', [ShippingAddressController::class, 'index']);
    Route::post('profile/addresses', [ShippingAddressController::class, 'store'])->middleware('throttle:30,1');
    Route::put('profile/addresses/{id}/default', [ShippingAddressController::class, 'setDefault'])->whereNumber('id')->middleware('throttle:30,1');
    Route::get('cart', [CartController::class, 'show']);
    Route::put('cart', [CartController::class, 'update']);
    Route::post('cart/merge', [CartController::class, 'merge']);
    Route::get('orders', [OrderController::class, 'index']);
    Route::post('orders', [OrderController::class, 'store'])->middleware('throttle:30,1');
    Route::post('checkout/discount', [CheckoutDiscountController::class, 'quote'])->middleware('throttle:15,1');
    Route::get('orders/{id}', [OrderController::class, 'show'])->whereNumber('id');
    Route::post('orders/{id}/cancel', [OrderController::class, 'cancel'])->whereNumber('id');
    Route::get('orders/{id}/payment', [PaymentController::class, 'instructions'])->whereNumber('id');
    Route::post('orders/{id}/payment/proofs', [PaymentController::class, 'upload'])->whereNumber('id')->middleware('throttle:15,1');

    Route::get('admin/orders', [OrderController::class, 'adminIndex'])->middleware('can:sales.review');
    Route::post('admin/orders', [OrderController::class, 'adminStore'])->middleware('can:sales.manage');
    Route::patch('admin/orders/{id}/status', [OrderController::class, 'update'])->whereNumber('id')->middleware('can:sales.manage');
    Route::patch('admin/orders/{id}/delivery', [OrderController::class, 'delivery'])->whereNumber('id')->middleware('can:sales.manage');
    Route::patch('admin/orders/{id}/payment', [PaymentController::class, 'verify'])->whereNumber('id')->middleware('can:payments.verify');
    Route::get('admin/orders/{id}/payment/proofs/{proof}', [PaymentController::class, 'download'])
        ->whereNumber(['id', 'proof'])->middleware('can:payments.verify');
});
