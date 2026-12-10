<?php

namespace App\Http\Controllers\Api\V1\Software;

use App\Http\Requests\Software\PurchaseSoftwareRequest;
use App\Http\Requests\Software\SetDesktopPinRequest;
use App\Http\Requests\Software\VerifyDesktopPinRequest;
use App\Http\Requests\Software\VerifyLicenseRequest;
use App\Http\Resources\Software\SoftwareResource;
use App\Services\Software\LicenseService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

class LicenseController
{
    public function __construct(private readonly LicenseService $licenses) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->licenses->licenses($request->user()->id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function adminIndex(): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->licenses->licenses(null))->additional(['success' => true, 'message' => 'Success']);
    }

    public function purchases(Request $request): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->licenses->purchases($request->user()->id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function adminPurchases(): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->licenses->purchases(null))->additional(['success' => true, 'message' => 'Success']);
    }

    public function purchase(PurchaseSoftwareRequest $request): SoftwareResource
    {
        return SoftwareResource::make($this->licenses->purchase($request->user()->id, $request->integer('plan_id'), $request->validated('checkout_key')))
            ->additional(['success' => true, 'message' => 'Đã tạo giao dịch.']);
    }

    public function instructions(Request $request, int $id): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Success', 'data' => $this->licenses->instructions($request->user()->id, $id)])
            ->header('Cache-Control', 'private, no-store');
    }

    public function verifyPurchase(Request $request, int $id): SoftwareResource
    {
        return SoftwareResource::make($this->licenses->verifyPurchase($id, $request->user()->id))
            ->additional(['success' => true, 'message' => 'Đã xác nhận thanh toán.']);
    }

    public function key(Request $request, int $id): JsonResponse
    {
        $key = $this->licenses->key($request->user()->id, $id);

        return response()->json(['success' => true, 'message' => 'Success', 'data' => ['key' => $key]])
            ->header('Cache-Control', 'no-store');
    }

    public function verify(VerifyLicenseRequest $request): JsonResponse
    {
        $result = $this->licenses->verifyKey($request->validated('key'), $request->validated('device'), $request->validated('workspace'));

        return response()->json(['success' => true, 'message' => 'Success', 'data' => $result])->header('Cache-Control', 'no-store');
    }

    public function sendKey(int $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Đã cấp và gửi mã bản quyền.',
            'data' => $this->licenses->issueKeyByAdmin($id),
        ])->header('Cache-Control', 'no-store');
    }

    public function desktopCredentials(Request $request, int $id): JsonResponse
    {
        return $this->credentialResponse($this->licenses->desktopCredentials($request->user()->id, $id));
    }

    public function desktopAdmin(Request $request): JsonResource
    {
        return JsonResource::make($this->licenses->desktopAdminAccess($request->user()->id))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function purchaseCredentials(Request $request, int $id): JsonResponse
    {
        return $this->credentialResponse($this->licenses->purchaseCredentials($request->user()->id, $id));
    }

    public function setDesktopPin(SetDesktopPinRequest $request, int $id): JsonResponse
    {
        return $this->credentialResponse(
            $this->licenses->desktopCredentials($request->user()->id, $id, $request->validated('pin')),
        );
    }

    public function verifyDesktopPin(VerifyDesktopPinRequest $request): JsonResponse
    {
        return $this->credentialResponse(['valid' => $this->licenses->verifyDesktopPin(
            $request->validated('key'), $request->validated('device'), $request->validated('pin'),
        )]);
    }

    private function credentialResponse(array $data): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Success', 'data' => $data])
            ->header('Cache-Control', 'no-store');
    }

    public function revoke(int $id): SoftwareResource
    {
        return SoftwareResource::make($this->licenses->revoke($id))->additional(['success' => true, 'message' => 'Đã thu hồi bản quyền.']);
    }
}
