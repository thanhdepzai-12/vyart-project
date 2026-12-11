<?php

namespace App\Services\Sales;

use Illuminate\Validation\ValidationException;

class CheckoutDiscountService
{
    public function quote(string $code, int $subtotal): array
    {
        $code = strtoupper($code);
        $discount = ((array) config('commerce.discounts', []))[$code] ?? [];
        $value = filter_var($discount['value'] ?? null, FILTER_VALIDATE_INT);
        $amount = match ($discount['type'] ?? null) {
            'fixed' => $value,
            'percent' => $value >= 1 && $value <= 99
                ? intdiv($subtotal, 100) * $value + intdiv(($subtotal % 100) * $value, 100) : 0,
            default => 0,
        };

        if ($amount <= 0 || $amount >= $subtotal) {
            throw ValidationException::withMessages(['discount_code' => 'Mã giảm giá không áp dụng cho đơn hàng này.']);
        }

        return ['code' => $code, 'amount' => $amount, 'total' => $subtotal - $amount];
    }
}
