<?php

namespace App\Http\Controllers\Api\V1\Software;

use App\Http\Requests\Software\IndexSoftwareRequest;
use App\Http\Requests\Software\PublishReleaseRequest;
use App\Http\Requests\Software\SavePlanRequest;
use App\Http\Requests\Software\SaveReleaseRequest;
use App\Http\Requests\Software\SaveSoftwareRequest;
use App\Http\Requests\Software\UploadCoverRequest;
use App\Http\Resources\Software\SoftwareResource;
use App\Services\Software\SoftwareService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SoftwareController
{
    public function __construct(private readonly SoftwareService $software) {}

    public function index(IndexSoftwareRequest $request): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->software->index(false, $request->validated('slug')))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function adminIndex(IndexSoftwareRequest $request): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->software->index(true, $request->validated('slug')))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function store(SaveSoftwareRequest $request): SoftwareResource
    {
        return SoftwareResource::make($this->software->save(null, $request->validated()))
            ->additional(['success' => true, 'message' => 'Đã tạo phần mềm.']);
    }

    public function update(SaveSoftwareRequest $request, int $id): SoftwareResource
    {
        return SoftwareResource::make($this->software->save($id, $request->validated()))
            ->additional(['success' => true, 'message' => 'Đã lưu phần mềm.']);
    }

    public function createAccessKeyPlan(SavePlanRequest $request): SoftwareResource
    {
        return SoftwareResource::make($this->software->createAccessKeyPlan($request->validated()))
            ->additional(['success' => true, 'message' => 'Đã tạo gói Access Key.']);
    }

    public function plan(SavePlanRequest $request, int $id): SoftwareResource
    {
        return SoftwareResource::make($this->software->plan($id, $request->validated(), create: $request->isMethod('POST')))
            ->additional(['success' => true, 'message' => 'Đã lưu gói.']);
    }

    public function updatePlan(SavePlanRequest $request, int $planId): SoftwareResource
    {
        return SoftwareResource::make($this->software->updatePlan($planId, $request->validated()))
            ->additional(['success' => true, 'message' => 'Đã cập nhật gói bán.']);
    }

    public function deletePlan(int $planId): JsonResponse
    {
        $this->software->deletePlan($planId);

        return response()->json(['success' => true, 'message' => 'Đã xóa gói bán.', 'data' => null]);
    }

    public function release(SaveReleaseRequest $request, int $id): SoftwareResource
    {
        $release = $this->software->release($id, $request->file('installer'), $request->safe()->except('installer'));

        return SoftwareResource::make($release)->additional(['success' => true, 'message' => 'Đã tải bản phát hành lên.']);
    }

    public function publish(PublishReleaseRequest $request, int $id): SoftwareResource
    {
        return SoftwareResource::make($this->software->publish($id, $request->boolean('is_published')))
            ->additional(['success' => true, 'message' => 'Đã cập nhật phát hành.']);
    }

    public function cover(UploadCoverRequest $request, int $id): SoftwareResource
    {
        $product = $this->software->cover($id, $request->file('cover'));

        return SoftwareResource::make($product)->additional(['success' => true, 'message' => 'Đã lưu ảnh bìa.']);
    }

    public function downloads(Request $request): AnonymousResourceCollection
    {
        return SoftwareResource::collection($this->software->downloads($request->user()->id))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function download(Request $request, int $id): JsonResponse
    {
        $url = $this->software->download($request->user()->id, $id);

        return response()->json(['success' => true, 'message' => 'Success', 'data' => ['url' => $url]])
            ->header('Cache-Control', 'no-store');
    }

    public function downloadLocal(int $id): BinaryFileResponse
    {
        $file = $this->software->localInstaller($id);

        return response()->download($file['path'], $file['name'], [
            'Cache-Control' => 'no-store',
            'Content-Type' => 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
        ])->setPrivate();
    }
}
