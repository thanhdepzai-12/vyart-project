<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Controllers\Controller;
use App\Http\Requests\PhotoBooth\IndexFramesRequest;
use App\Http\Requests\PhotoBooth\StoreFrameRequest;
use App\Http\Requests\PhotoBooth\ToggleFrameStatusRequest;
use App\Http\Requests\PhotoBooth\UpdateFrameRequest;
use App\Http\Resources\PhotoBooth\FrameResource;
use App\Services\PhotoBooth\FrameService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class AdminFrameController extends Controller
{
    public function __construct(
        private readonly FrameService $frames,
    ) {}

    public function index(IndexFramesRequest $request): AnonymousResourceCollection
    {
        $validated = $request->validated();
        $paginated = $this->frames->listAdmin(
            $request->user(),
            $validated,
            (int) ($validated['per_page'] ?? 15),
        );

        return FrameResource::collection($paginated)
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function store(StoreFrameRequest $request): JsonResponse
    {
        $result = $this->frames->create(
            $request->user(),
            $request->validated(),
            $request->file('frame_file'),
            $request->file('thumbnail_file'),
        );

        return (new FrameResource($result['frame'], $result['transparency_warning']))
            ->additional(['success' => true, 'message' => 'Frame created'])
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, int $id): FrameResource
    {
        $frame = $this->frames->getAdminById($request->user(), $id);

        return (new FrameResource($frame))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function update(UpdateFrameRequest $request, int $id): FrameResource
    {
        $result = $this->frames->update(
            $request->user(),
            $id,
            $request->validated(),
            $request->file('frame_file'),
            $request->file('thumbnail_file'),
        );

        return (new FrameResource($result['frame'], $result['transparency_warning']))
            ->additional(['success' => true, 'message' => 'Frame updated']);
    }

    public function destroy(Request $request, int $id): Response
    {
        $this->frames->delete($request->user(), $id);

        return response()->noContent();
    }

    public function toggleStatus(ToggleFrameStatusRequest $request, int $id): FrameResource
    {
        $frame = $this->frames->toggleStatus(
            $request->user(),
            $id,
            (bool) $request->validated('is_active'),
        );

        return (new FrameResource($frame))
            ->additional(['success' => true, 'message' => 'Frame status updated']);
    }

    public function duplicate(Request $request, int $id): JsonResponse
    {
        $copy = $this->frames->duplicate($request->user(), $id);

        return (new FrameResource($copy))
            ->additional(['success' => true, 'message' => 'Frame duplicated'])
            ->response()
            ->setStatusCode(201);
    }
}
