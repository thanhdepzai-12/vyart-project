<?php

namespace App\Http\Controllers\Api\V1\Sales;

use App\Http\Requests\Sales\SaveCartRequest;
use App\Http\Resources\Sales\CartResource;
use App\Services\Sales\CartService;
use Illuminate\Http\Request;

class CartController
{
    public function __construct(private readonly CartService $carts) {}

    public function show(Request $request): CartResource
    {
        return CartResource::make($this->carts->show($request->user()->id))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function update(SaveCartRequest $request): CartResource
    {
        return CartResource::make($this->carts->save($request->user()->id, $request->validated('items'), false))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function merge(SaveCartRequest $request): CartResource
    {
        return CartResource::make($this->carts->save($request->user()->id, $request->validated('items'), true))
            ->additional(['success' => true, 'message' => 'Success']);
    }
}
