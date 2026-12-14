<?php

use App\Http\Controllers\Api\V1\Catalog\InventoryController;
use App\Http\Controllers\Api\V1\Catalog\ProductController;
use App\Http\Controllers\Api\V1\Catalog\ProductReviewController;
use App\Http\Controllers\Api\V1\Catalog\TaxonomyController;
use Illuminate\Support\Facades\Route;

Route::get('products', [ProductController::class, 'index']);
Route::get('products/version', [ProductController::class, 'version']);
Route::get('products/{key}', [ProductController::class, 'show']);
Route::get('media/products/{filename}', [ProductController::class, 'media'])
    ->where('filename', '[A-Za-z0-9_-]+-(?:card|detail)\.webp');
Route::get('products/{product}/reviews', [ProductReviewController::class, 'index'])->whereNumber('product');
Route::put('products/{product}/reviews', [ProductReviewController::class, 'update'])->whereNumber('product')
    ->middleware(['auth:sanctum', 'throttle:12,1']);
Route::get('brands', [TaxonomyController::class, 'brands']);

Route::prefix('admin')->middleware('auth:sanctum')->group(function (): void {
    Route::get('products', [ProductController::class, 'adminIndex'])->middleware('can:catalog.operate');
    Route::get('products/{id}', [ProductController::class, 'adminShow'])->whereNumber('id')->middleware('can:catalog.operate');
    Route::middleware('can:catalog.manage')->group(function (): void {
        Route::post('products', [ProductController::class, 'store']);
        Route::match(['patch', 'put'], 'products/{id}', [ProductController::class, 'update'])->whereNumber('id');
        Route::delete('products/{id}', [ProductController::class, 'destroy'])->whereNumber('id');
        Route::post('products/{id}/images', [ProductController::class, 'upload'])->whereNumber('id');
    });
    Route::middleware('can:inventory.manage')->group(function (): void {
        Route::get('products/{id}/stock', [InventoryController::class, 'history'])->whereNumber('id');
        Route::post('products/{id}/stock', [InventoryController::class, 'adjust'])->whereNumber('id');
        Route::get('products/{id}/units', [InventoryController::class, 'units'])->whereNumber('id');
        Route::post('products/{id}/units', [InventoryController::class, 'addUnit'])->whereNumber('id');
    });
});
