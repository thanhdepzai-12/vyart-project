<?php

namespace App\Services\Sales;

use App\Models\Cart;
use App\Repositories\Sales\CartRepository;
use Illuminate\Support\Facades\DB;

class CartService
{
    public function __construct(private readonly CartRepository $carts) {}

    public function show(int $userId): ?Cart
    {
        return $this->carts->read($userId);
    }

    public function save(int $userId, array $items, bool $merge): Cart
    {
        return DB::transaction(function () use ($userId, $items, $merge): Cart {
            $cart = $this->carts->lock($userId);
            $combined = $merge ? array_column($cart->items, null, 'product_id') : [];
            foreach ($items as $item) {
                $productId = (int) $item['product_id'];
                $quantity = (int) $item['quantity'];
                $combined[$productId] = [
                    'product_id' => $productId,
                    'quantity' => max($combined[$productId]['quantity'] ?? 0, $quantity),
                ];
            }

            return $this->carts->save($cart, array_slice($combined, 0, 50, true));
        }, 3);
    }
}
