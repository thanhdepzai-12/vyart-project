<?php

namespace App\Repositories\Sales;

use App\Models\Cart;

class CartRepository
{
    public function read(int $userId): ?Cart
    {
        return Cart::query()->where('user_id', $userId)->first();
    }

    public function lock(int $userId): Cart
    {
        Cart::query()->firstOrCreate(['user_id' => $userId], ['items' => []]);

        return Cart::query()->where('user_id', $userId)->lockForUpdate()->firstOrFail();
    }

    public function save(Cart $cart, array $items): Cart
    {
        $cart->update(['items' => array_values($items)]);

        return $cart;
    }
}
