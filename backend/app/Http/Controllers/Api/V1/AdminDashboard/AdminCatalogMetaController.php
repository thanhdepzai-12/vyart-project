<?php

namespace App\Http\Controllers\Api\V1\AdminDashboard;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdminDashboard\CatalogEntityRequest;
use App\Services\AdminDashboard\CatalogAdminService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AdminCatalogMetaController extends Controller
{
    public function __construct(
        private readonly CatalogAdminService $catalog,
    ) {}

    public function categories(Request $request): JsonResponse
    {
        $items = $this->catalog->listCategories($request->user())->map(fn ($cat) => [
            'id' => $cat->id,
            'name' => $cat->name,
            'slug' => $cat->slug,
            'description' => $cat->description,
            'is_active' => (bool) $cat->is_active,
            'collection_type' => $cat->collection_type,
            'products_count' => (int) ($cat->products_count ?? 0),
        ])->all();

        return response()->json(['success' => true, 'message' => 'Success', 'data' => $items]);
    }

    public function storeCategory(CatalogEntityRequest $request): JsonResponse
    {
        $cat = $this->catalog->createCategory($request->user(), $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Category created',
            'data' => [
                'id' => $cat->id,
                'name' => $cat->name,
                'slug' => $cat->slug,
                'description' => $cat->description,
                'is_active' => (bool) $cat->is_active,
                'collection_type' => $cat->collection_type,
                'products_count' => (int) ($cat->products_count ?? 0),
            ],
        ], 201);
    }

    public function updateCategory(CatalogEntityRequest $request, int $id): JsonResponse
    {
        $cat = $this->catalog->updateCategory($request->user(), $id, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Category updated',
            'data' => [
                'id' => $cat->id,
                'name' => $cat->name,
                'slug' => $cat->slug,
                'description' => $cat->description,
                'is_active' => (bool) $cat->is_active,
                'collection_type' => $cat->collection_type,
                'products_count' => (int) ($cat->products_count ?? 0),
            ],
        ]);
    }

    public function destroyCategory(Request $request, int $id): Response
    {
        $this->catalog->deleteCategory($request->user(), $id);

        return response()->noContent();
    }

    public function brands(Request $request): JsonResponse
    {
        $items = $this->catalog->listBrands($request->user())->map(fn ($brand) => [
            'id' => $brand->id,
            'name' => $brand->name,
            'slug' => $brand->slug,
            'is_active' => (bool) $brand->is_active,
            'products_count' => (int) ($brand->products_count ?? 0),
        ])->all();

        return response()->json(['success' => true, 'message' => 'Success', 'data' => $items]);
    }

    public function storeBrand(CatalogEntityRequest $request): JsonResponse
    {
        $brand = $this->catalog->createBrand($request->user(), $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Brand created',
            'data' => [
                'id' => $brand->id,
                'name' => $brand->name,
                'slug' => $brand->slug,
                'is_active' => (bool) $brand->is_active,
                'products_count' => (int) ($brand->products_count ?? 0),
            ],
        ], 201);
    }

    public function updateBrand(CatalogEntityRequest $request, int $id): JsonResponse
    {
        $brand = $this->catalog->updateBrand($request->user(), $id, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Brand updated',
            'data' => [
                'id' => $brand->id,
                'name' => $brand->name,
                'slug' => $brand->slug,
                'is_active' => (bool) $brand->is_active,
                'products_count' => (int) ($brand->products_count ?? 0),
            ],
        ]);
    }

    public function destroyBrand(Request $request, int $id): Response
    {
        $this->catalog->deleteBrand($request->user(), $id);

        return response()->noContent();
    }
}
