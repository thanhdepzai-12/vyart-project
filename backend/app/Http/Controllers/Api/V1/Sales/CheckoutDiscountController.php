<?php

namespace App\Http\Controllers\Api\V1\Sales;

use App\Http\Requests\Sales\CheckoutDiscountRequest;
use App\Services\Sales\CheckoutDiscountService;
use Illuminate\Http\JsonResponse;

class CheckoutDiscountController
{
    public function quote(CheckoutDiscountRequest $request, CheckoutDiscountService $discounts): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $discounts->quote($request->validated('discount_code'), $request->integer('subtotal')),
        ]);
    }
}
