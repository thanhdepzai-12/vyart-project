<?php

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Controllers\Controller;
use App\Http\Requests\Catalog\IndexCategoriesRequest;
use App\Http\Resources\Catalog\CategoryResource;
use App\Services\Catalog\CatalogCacheService;
use App\Services\Catalog\CategoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class CategoryController extends Controller
{
    public function __construct(
        private readonly CategoryService $categories,
        private readonly CatalogCacheService $cache,
    ) {}

    public function index(IndexCategoriesRequest $request): JsonResponse|Response
    {
        $page = (int) $request->validated('page', 1);
        $perPage = (int) $request->validated('per_page', 20);
        $entry = $this->cache->rememberCategories($page, $perPage, function () use ($request, $page, $perPage): array {
            $categories = $this->categories->listActive(page: $page, perPage: $perPage);

            return CategoryResource::collection($categories)
                ->withQuery($request->safe()->only(['per_page']))
                ->additional(['success' => true, 'message' => 'Success'])
                ->response($request)
                ->getData(true);
        });

        return $this->cache->toHttpResponse($request, $entry);
    }
}
