<?php

namespace App\Http\Controllers\Api\V1\Sales;

use App\Http\Requests\Sales\AdminCheckoutRequest;
use App\Http\Requests\Sales\CheckoutRequest;
use App\Http\Requests\Sales\OrderIndexRequest;
use App\Http\Requests\Sales\OrderStatusRequest;
use App\Http\Requests\Sales\UpdateDeliveryRequest;
use App\Http\Resources\Sales\OrderResource;
use App\Services\Sales\CheckoutService;
use App\Services\Sales\OrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class OrderController
{
    public function __construct(
        private readonly OrderService $orders,
        private readonly CheckoutService $checkout,
    ) {}

    public function index(OrderIndexRequest $request): AnonymousResourceCollection
    {
        return OrderResource::collection($this->orders->index($request->user()->id, $request->validated()))
            ->withQuery($request->validated())->additional(['success' => true, 'message' => 'Success']);
    }

    public function adminIndex(OrderIndexRequest $request): AnonymousResourceCollection
    {
        return OrderResource::collection($this->orders->index(null, $request->validated()))
            ->withQuery($request->validated())->additional(['success' => true, 'message' => 'Success']);
    }

    public function show(Request $request, int $id): OrderResource
    {
        return OrderResource::make($this->orders->show($id, $request->user()->id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function store(CheckoutRequest $request): JsonResponse
    {
        $order = $this->checkout->placeOrder($request->user()->id, $request->validated());

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã đặt hàng.'])->response()->setStatusCode(201);
    }

    public function adminStore(AdminCheckoutRequest $request): JsonResponse
    {
        $order = $this->checkout->placeOrder($request->integer('user_id'), $request->validated(), $request->user()->id);

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã tạo đơn.'])->response()->setStatusCode(201);
    }

    public function cancel(Request $request, int $id): OrderResource
    {
        $order = $this->orders->transition($request->user(), $id, 'cancelled', false);

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã hủy đơn.']);
    }

    public function update(OrderStatusRequest $request, int $id): OrderResource
    {
        $order = $this->orders->transition($request->user(), $id, $request->validated('status'), true);

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã cập nhật đơn.']);
    }

    public function delivery(UpdateDeliveryRequest $request, int $id): OrderResource
    {
        $order = $this->orders->updateDelivery($id, $request->validated());

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã lưu giao hàng.']);
    }
}
