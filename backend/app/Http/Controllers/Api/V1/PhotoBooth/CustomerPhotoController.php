<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Controllers\Controller;
use App\Http\Requests\PhotoBooth\SaveSessionPhotoRequest;
use App\Http\Resources\PhotoBooth\PhotoResource;
use App\Services\PhotoBooth\PhotoGalleryService;
use App\Services\PhotoBooth\PhotoSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class CustomerPhotoController extends Controller
{
    public function __construct(
        private readonly PhotoSessionService $sessions,
        private readonly PhotoGalleryService $gallery,
    ) {}

    public function store(SaveSessionPhotoRequest $request, int $id): JsonResponse
    {
        $photo = $this->sessions->saveResult(
            $request->user(),
            $id,
            $request->file('photo'),
            $request->validated('session_token'),
        );

        return (new PhotoResource($photo))
            ->additional(['success' => true, 'message' => 'Photo saved'])
            ->response()
            ->setStatusCode(201);
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $perPage = (int) $request->integer('per_page', 12);
        $photos = $this->gallery->listForUser($request->user(), $perPage);

        return PhotoResource::collection($photos)
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function show(Request $request, int $id): PhotoResource
    {
        $photo = $this->gallery->showForUser($request->user(), $id);

        return (new PhotoResource($photo))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function download(Request $request, int $id): JsonResponse
    {
        $format = $request->validate(['format' => 'sometimes|in:png,jpeg'])['format'] ?? 'png';
        $payload = $this->gallery->generateDownloadUrl($request->user(), $id, $format);

        return response()->json([
            'success' => true,
            'message' => 'Success',
            'data' => $payload,
        ]);
    }

    public function export(int $id, string $format): Response
    {
        $bytes = $this->gallery->exportSignedPhoto($id, $format);
        $extension = $format === 'jpeg' ? 'jpg' : 'png';

        return response($bytes, headers: [
            'Content-Type' => 'image/'.$format,
            'Content-Disposition' => 'attachment; filename="myfcam-photobooth-'.$id.'.'.$extension.'"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function destroy(Request $request, int $id): Response
    {
        $this->gallery->deleteForUser($request->user(), $id);

        return response()->noContent();
    }
}
