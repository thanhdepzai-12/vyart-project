<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Controllers\Controller;
use App\Http\Requests\PhotoBooth\CompleteSessionRequest;
use App\Http\Requests\PhotoBooth\IndexFramesRequest;
use App\Http\Requests\PhotoBooth\StartSessionRequest;
use App\Http\Resources\PhotoBooth\FrameCategoryResource;
use App\Http\Resources\PhotoBooth\FrameResource;
use App\Http\Resources\PhotoBooth\SessionResource;
use App\Services\PhotoBooth\FrameCategoryService;
use App\Services\PhotoBooth\FrameService;
use App\Services\PhotoBooth\PhotoSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class PublicPhotoBoothController extends Controller
{
    public function __construct(
        private readonly FrameCategoryService $categories,
        private readonly FrameService $frames,
        private readonly PhotoSessionService $sessions,
    ) {}

    public function categories(): AnonymousResourceCollection
    {
        return FrameCategoryResource::collection($this->categories->listPublic())
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function frames(IndexFramesRequest $request): AnonymousResourceCollection
    {
        $validated = $request->validated();
        $paginated = $this->frames->listPublic(
            $validated,
            (int) ($validated['per_page'] ?? 24),
        );

        return FrameResource::collection($paginated)
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function showFrame(string $slug): FrameResource
    {
        $frame = $this->frames->getPublicBySlug($slug);

        return (new FrameResource($frame))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function startSession(StartSessionRequest $request): JsonResponse
    {
        $result = $this->sessions->startSession(
            $request->user('sanctum'),
            (int) $request->validated('frame_id'),
        );

        return (new SessionResource($result['session'], $result['session_token']))
            ->additional(['success' => true, 'message' => 'Session started'])
            ->response()
            ->setStatusCode(201);
    }

    public function completeSession(CompleteSessionRequest $request, int $id): SessionResource
    {
        $session = $this->sessions->completeSession(
            $id,
            $request->user('sanctum'),
            $request->validated('session_token'),
        );

        return (new SessionResource($session))
            ->additional(['success' => true, 'message' => 'Session completed']);
    }

    /**
     * Serve public Photo Booth frame/thumbnail assets through the API middleware
     * so local dev (without R2 custom domain) receives CORS headers for HTML5 Canvas export.
     */
    public function publicAsset(string $path): StreamedResponse
    {
        $clean = ltrim(str_replace('\\', '/', $path), '/');
        if (
            str_contains($clean, '..') ||
            (! str_starts_with($clean, 'photobooth/frames/') && ! str_starts_with($clean, 'photobooth/thumbnails/'))
        ) {
            throw new NotFoundHttpException('Asset not found.');
        }

        $diskName = (string) config('photobooth.disks.public', 'public');
        $disk = Storage::disk($diskName);
        if (! $disk->exists($clean)) {
            $fallback = Storage::disk('public');
            if ($diskName !== 'public' && $fallback->exists($clean)) {
                $disk = $fallback;
            } else {
                throw new NotFoundHttpException('Asset not found.');
            }
        }

        $mime = str_ends_with(strtolower($clean), '.png')
            ? 'image/png'
            : (str_ends_with(strtolower($clean), '.webp') ? 'image/webp' : 'image/jpeg');

        return $disk->response($clean, basename($clean), [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }
}
