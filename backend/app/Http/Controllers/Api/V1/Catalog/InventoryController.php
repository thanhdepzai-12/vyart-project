<?php

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Requests\Catalog\AddUnitRequest;
use App\Http\Requests\Catalog\AdjustStockRequest;
use App\Http\Resources\Catalog\InventoryResource;
use App\Http\Resources\Catalog\ProductResource;
use App\Services\Catalog\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class InventoryController
{
    public function __construct(private readonly InventoryService $inventory) {}

    public function adjust(AdjustStockRequest $request, int $id): ProductResource
    {
        $product = $this->inventory->adjust($id, $request->user()->id, $request->integer('delta'), $request->validated('reason'));

        return ProductResource::make($product)->additional(['success' => true, 'message' => 'Đã cập nhật tồn kho.']);
    }

    public function history(int $id): AnonymousResourceCollection
    {
        return InventoryResource::collection($this->inventory->history($id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function units(int $id): AnonymousResourceCollection
    {
        return InventoryResource::collection($this->inventory->units($id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function addUnit(AddUnitRequest $request, int $id): JsonResponse
    {
        $unit = $this->inventory->addUnit($id, $request->validated('serial'));

        return InventoryResource::make($unit)->additional(['success' => true, 'message' => 'Đã thêm thiết bị.'])->response()->setStatusCode(201);
    }
}
