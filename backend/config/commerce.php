<?php

return [
    'order_hold_minutes' => (int) env('ORDER_PENDING_HOLD_MINUTES', 0),
    'discounts' => json_decode((string) env('CHECKOUT_DISCOUNTS', '{}'), true) ?: [],
    'rental' => [
        'max_days' => (int) env('RENTAL_MAX_DAYS', 30),
        'hold_minutes' => (int) env('RENTAL_HOLD_MINUTES', 30),
        'late_fee_per_day' => (int) env('RENTAL_LATE_FEE_PER_DAY', 0),
    ],
];
