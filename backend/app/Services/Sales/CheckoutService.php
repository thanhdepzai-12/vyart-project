<?php

namespace App\Services\Sales;

use App\Enums\UserRole;
use App\Models\Order;
use App\Repositories\Auth\UserRepository;
use App\Repositories\Catalog\ProductRepository;
use App\Repositories\Sales\CartRepository;
use App\Repositories\Sales\OrderRepository;
use App\Services\Auth\ShippingAddressService;
use App\Services\Catalog\InventoryService;
use App\Services\Payments\SepayIntentService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CheckoutService
{
    public function __construct(
        private readonly ProductRepository $products,
        private readonly InventoryService $inventory,
        private readonly OrderRepository $orders,
        private readonly CartRepository $carts,
        private readonly UserRepository $users,
        private readonly SepayIntentService $sepay,
        private readonly ShippingAddressService $shippingAddresses,
        private readonly CheckoutDiscountService $discounts,
    ) {}

    public function placeOrder(int $userId, array $data, ?int $actorId = null): Order
    {
        $customer = $this->users->find($userId);
        if ($actorId !== null && $customer->role !== UserRole::Customer) {
            throw ValidationException::withMessages(['user_id' => 'Chọn tài khoản khách hàng.']);
        }

        return DB::transaction(function () use ($userId, $data, $actorId): Order {
            $cart = $this->carts->lock($userId);
            $lines = collect($data['items'])->sortBy('product_id');
            $customerInfo = isset($data['shipping_address_id'])
                ? $this->shippingAddresses->checkoutDetails($userId, (int) $data['shipping_address_id']) + ['note' => $data['customer_info']['note'] ?? null]
                : $data['customer_info'];
            $discountCode = strtoupper($data['discount_code'] ?? '');
            $attempt = [
                $data['method'],
                $lines->map(fn (array $line) => [(int) $line['product_id'], (int) $line['quantity'], (int) $line['expected_price']])->values(),
                array_map(fn (string $field) => $customerInfo[$field] ?? null, ['fullName', 'phone', 'address', 'note']),
            ];
            if ($discountCode !== '') {
                $attempt[] = $discountCode;
            }
            $fingerprint = hash('sha256', json_encode($attempt, JSON_THROW_ON_ERROR));
            $existing = $this->orders->byCheckoutKey($userId, $data['checkout_key']);
            if ($existing) {
                abort_if($existing->checkout_fingerprint && ! hash_equals($existing->checkout_fingerprint, $fingerprint),
                    409, 'Mã tạo đơn đã dùng cho nội dung khác.');

                return $existing;
            }
            if ($data['method'] === 'bank_transfer' && ! $this->sepay->platformAvailable()) {
                throw ValidationException::withMessages(['method' => 'Thanh toán qua SePay hiện chưa khả dụng.']);
            }
            $total = 0;
            $items = [];
            $lockedProducts = [];
            foreach ($lines as $line) {
                $product = $this->products->loaded($this->products->lock((int) $line['product_id']));
                $price = $product->sale_price;
                $quantity = (int) $line['quantity'];
                if (! $product->is_active || ! $product->category?->is_active || $price === null || $product->stock < $quantity) {
                    throw ValidationException::withMessages(['items' => 'Sản phẩm không đủ hàng: '.$product->name]);
                }
                if ($price !== (int) $line['expected_price']) {
                    throw ValidationException::withMessages(['items' => 'Giá sản phẩm đã thay đổi: '.$product->name]);
                }
                $items[] = [
                    'product_id' => $product->id, 'title' => $product->name, 'unit_price' => $price, 'quantity' => $quantity,
                    'collection_type' => $product->category->collection_type,
                    'image_url' => $product->imageUrl(),
                ];
                $lockedProducts[] = [$product, $quantity];
                $total += $price * $quantity;
            }
            $discount = $discountCode === '' ? null : $this->discounts->quote($discountCode, $total);
            $order = $this->orders->create([
                'user_id' => $userId, 'checkout_key' => $data['checkout_key'], 'checkout_fingerprint' => $fingerprint,
                'code' => 'MFC-'.Str::upper(Str::random(18)), 'total_amount' => $discount['total'] ?? $total,
                'discount_code' => $discount['code'] ?? null, 'discount_amount' => $discount['amount'] ?? 0,
                'customer_info' => $customerInfo,
                'hold_expires_at' => config('commerce.order_hold_minutes') > 0 ? now()->addMinutes(config('commerce.order_hold_minutes')) : null,
            ], $items, $data['method']);
            if ($data['method'] === 'bank_transfer') {
                $this->sepay->platformOrder($order);
            }

            foreach ($lockedProducts as [$product, $quantity]) {
                $this->inventory->holdForSale($product, $quantity, $order->id);
                $this->inventory->changeStock($product, -$quantity, 'Giữ hàng cho '.$order->code, $userId);
            }
            $this->orders->changeStatus($order, 'pending', $actorId ?? $userId);
            if ($actorId === null) {
                $this->carts->save($cart, []);
            }

            return $this->orders->find($order->id, $userId);
        }, 3);
    }
}
