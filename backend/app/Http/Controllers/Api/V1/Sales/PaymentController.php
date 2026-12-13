<?php

namespace App\Http\Controllers\Api\V1\Sales;

use App\Http\Requests\Sales\PaymentStatusRequest;
use App\Http\Requests\Sales\UploadProofRequest;
use App\Http\Resources\Sales\OrderResource;
use App\Services\Sales\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController
{
    public function __construct(private readonly PaymentService $payments) {}

    public function options(): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Success', 'data' => $this->payments->options()]);
    }

    public function instructions(Request $request, int $id): JsonResponse
    {
        $instructions = $this->payments->instructions($request->user()->id, $id);

        return response()->json(['success' => true, 'message' => 'Success', 'data' => $instructions])
            ->header('Cache-Control', 'private, no-store');
    }

    public function upload(UploadProofRequest $request, int $id): OrderResource
    {
        $order = $this->payments->upload($request->user()->id, $id, $request->file('proof'));

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã gửi minh chứng.']);
    }

    public function verify(PaymentStatusRequest $request, int $id): OrderResource
    {
        $order = $this->payments->verify($request->user()->id, $id, $request->validated('status'));

        return OrderResource::make($order)->additional(['success' => true, 'message' => 'Đã kiểm tra thanh toán.']);
    }

    public function download(int $id, int $proof): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Success', 'data' => ['url' => $this->payments->download($id, $proof)]]);
    }
}
