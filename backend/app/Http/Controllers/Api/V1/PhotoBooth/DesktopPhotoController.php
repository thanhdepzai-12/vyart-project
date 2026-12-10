<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Requests\PhotoBooth\DesktopPhotoRequest;
use App\Http\Resources\PhotoBooth\DesktopPhotoResource;
use App\Services\PhotoBooth\DesktopPhotoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class DesktopPhotoController
{
    public function __construct(private readonly DesktopPhotoService $photos) {}

    public function index(DesktopPhotoRequest $request): JsonResponse
    {
        $local = $request->usesLocalGallery();

        return DesktopPhotoResource::collection($this->photos->list($request->validated(), $request->validated('date'), $local))
            ->additional(['success' => true, 'message' => 'Success', 'meta' => ['local_gallery' => $local]])
            ->response()->header('Cache-Control', 'private, no-store');
    }

    public function store(DesktopPhotoRequest $request): JsonResponse
    {
        return DesktopPhotoResource::make($this->photos->save($request->validated(), $request->file('photo'), $request->usesLocalGallery()))
            ->additional(['success' => true, 'message' => 'Đã lưu ảnh vào kho riêng.'])->response()->header('Cache-Control', 'private, no-store');
    }

    public function download(DesktopPhotoRequest $request, int $id): JsonResponse
    {
        return DesktopPhotoResource::make($this->photos->download($request->validated(), $id, $request->usesLocalGallery()))
            ->additional(['success' => true, 'message' => 'Success'])->response()->header('Cache-Control', 'private, no-store');
    }

    public function destroy(DesktopPhotoRequest $request, int $id): Response
    {
        $this->photos->delete($request->validated(), $id, $request->usesLocalGallery());

        return response()->noContent();
    }
}
