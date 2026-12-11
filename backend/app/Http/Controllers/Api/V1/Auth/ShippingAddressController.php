<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Auth\StoreShippingAddressRequest;
use App\Http\Resources\Auth\ShippingAddressResource;
use App\Services\Auth\ShippingAddressService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ShippingAddressController
{
    public function __construct(private readonly ShippingAddressService $addresses) {}

    public function index(Request $request): JsonResponse
    {
        return ShippingAddressResource::collection($this->addresses->list($request->user()->id))
            ->additional(['success' => true])->response()->header('Cache-Control', 'private, no-store');
    }

    public function store(StoreShippingAddressRequest $request): JsonResponse
    {
        return ShippingAddressResource::make($this->addresses->create($request->user()->id, $request->validated()))
            ->additional(['success' => true])->response()->setStatusCode(201);
    }

    public function setDefault(Request $request, int $id): ShippingAddressResource
    {
        return ShippingAddressResource::make($this->addresses->setDefault($request->user()->id, $id))
            ->additional(['success' => true]);
    }
}
