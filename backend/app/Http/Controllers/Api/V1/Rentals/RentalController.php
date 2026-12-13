<?php

namespace App\Http\Controllers\Api\V1\Rentals;

use App\Http\Requests\Rentals\MaintenanceRequest;
use App\Http\Requests\Rentals\RentalStatusRequest;
use App\Http\Resources\Catalog\InventoryResource;
use App\Http\Resources\Rentals\RentalResource;
use App\Services\Rentals\RentalService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class RentalController
{
    public function __construct(private readonly RentalService $rentals) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return RentalResource::collection($this->rentals->index($request->user()->id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function adminIndex(): AnonymousResourceCollection
    {
        return RentalResource::collection($this->rentals->index(null))->additional(['success' => true, 'message' => 'Success']);
    }

    public function cancel(Request $request, int $id): RentalResource
    {
        $order = $this->rentals->transition($request->user(), $id, ['status' => 'cancelled'], false);

        return RentalResource::make($order)->additional(['success' => true, 'message' => 'Đã hủy lịch.']);
    }

    public function status(RentalStatusRequest $request, int $id): RentalResource
    {
        $order = $this->rentals->transition($request->user(), $id, $request->validated(), true);

        return RentalResource::make($order)->additional(['success' => true, 'message' => 'Đã cập nhật lịch.']);
    }

    public function maintenance(MaintenanceRequest $request, int $product, int $unit): InventoryResource
    {
        $record = $this->rentals->maintenance($product, $unit, $request->user()->id, $request->boolean('maintenance'));

        return InventoryResource::make($record)->additional(['success' => true, 'message' => 'Đã cập nhật thiết bị.']);
    }

    public function markPaid(Request $request, int $id): RentalResource
    {
        $order = $this->rentals->markRentPaid($id, $request->user()->id);

        return RentalResource::make($order)->additional(['success' => true, 'message' => 'Đã ghi nhận tiền thuê.']);
    }
}
