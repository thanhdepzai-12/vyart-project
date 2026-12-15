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

    public function initChunkedRelease(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'version' => ['required', 'string', 'max:48'],
            'platform' => ['required', 'in:windows,macos,linux'],
            'notes' => ['nullable', 'string', 'max:10000'],
            'is_public_free' => ['required', 'boolean'],
            'is_published' => ['required', 'boolean'],
            'file_name' => ['required', 'string', 'max:200', 'regex:/\.(zip|msi|exe|dmg|deb)$/i'],
            'total_size' => ['required', 'integer', 'min:1', 'max:209715200'],
            'total_chunks' => ['required', 'integer', 'min:1', 'max:200'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Đã khởi tạo phiên tải lên.',
            'data' => $this->software->initChunkedRelease($id, $validated),
        ], 201);
    }

    public function uploadReleaseChunk(Request $request, int $id, string $uploadId): JsonResponse
    {
        $validated = $request->validate([
            'chunk_index' => ['required', 'integer', 'min:0', 'max:199'],
            'chunk' => ['required', 'file', 'max:8192'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Đã nhận phần dữ liệu.',
            'data' => $this->software->storeReleaseChunk($id, $uploadId, (int) $validated['chunk_index'], $request->file('chunk')),
        ]);
    }

    public function completeChunkedRelease(int $id, string $uploadId): SoftwareResource
    {
        $release = $this->software->completeChunkedRelease($id, $uploadId);

        return SoftwareResource::make($release)->additional(['success' => true, 'message' => 'Đã tải bản phát hành lên.']);
    }

    public function publish(PublishReleaseRequest $request, int $id): SoftwareResource
    {
        return SoftwareResource::make($this->software->publish($id, $request->boolean('is_published')))
            ->additional(['success' => true, 'message' => 'Đã cập nhật phát hành.']);
    }

    public function deleteRelease(int $id): JsonResponse
    {
        $this->software->deleteRelease($id);

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa bản phát hành và tệp cài đặt khỏi kho lưu trữ.',
            'data' => null,
        ]);
    }

    public function purgeOrphanedReleases(): JsonResponse
    {
        $summary = $this->software->purgeOrphanedReleaseFiles();
        $freedMb = round($summary['freed_bytes'] / (1024 * 1024), 2);
        $message = $summary['deleted_count'] > 0
            ? "Đã dọn {$summary['deleted_count']} tệp thừa (giải phóng {$freedMb} MB)."
            : 'Kho lưu trữ đã sạch, không có tệp thừa.';

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $summary,
        ]);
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
