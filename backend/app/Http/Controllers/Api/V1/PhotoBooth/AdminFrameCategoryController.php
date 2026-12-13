<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Controllers\Controller;
use App\Http\Requests\PhotoBooth\StoreFrameCategoryRequest;
use App\Http\Requests\PhotoBooth\UpdateFrameCategoryRequest;
use App\Http\Resources\PhotoBooth\FrameCategoryResource;
use App\Services\PhotoBooth\FrameCategoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class AdminFrameCategoryController extends Controller
{
    public function __construct(
        private readonly FrameCategoryService $categories,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return FrameCategoryResource::collection($this->categories->listAdmin($request->user()))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function store(StoreFrameCategoryRequest $request): JsonResponse
    {
        $category = $this->categories->create($request->user(), $request->validated());

        return (new FrameCategoryResource($category))
            ->additional(['success' => true, 'message' => 'Category created'])
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateFrameCategoryRequest $request, int $id): FrameCategoryResource
    {
        $category = $this->categories->update($request->user(), $id, $request->validated());

        return (new FrameCategoryResource($category))
            ->additional(['success' => true, 'message' => 'Category updated']);
    }

    public function destroy(Request $request, int $id): Response
    {
        $this->categories->delete($request->user(), $id);

        return response()->noContent();
    }
}
