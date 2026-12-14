<?php

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Requests\Catalog\IndexProductsRequest;
use App\Http\Requests\Catalog\SaveProductRequest;
use App\Http\Requests\Catalog\UploadProductImageRequest;
use App\Http\Resources\Catalog\ProductResource;
use App\Services\Catalog\CatalogCacheService;
use App\Services\Catalog\ProductService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProductController
{
    public function __construct(
        private readonly ProductService $products,
        private readonly CatalogCacheService $cache,
    ) {}

    public function version(): JsonResponse
    {
        $version = $this->cache->currentVersion();

        return response()->json([
            'success' => true,
            'message' => 'Success',
            'data' => [
                'version' => $version,
            ],
        ], 200, [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
            'X-Catalog-Version' => $version,
        ]);
    }

    public function index(IndexProductsRequest $request): JsonResponse|Response
    {
        $validated = $request->validated();
        $entry = $this->cache->rememberList($validated, function () use ($request, $validated): array {
            $products = $this->products->index($validated);

            return ProductResource::collection($products)
                ->withQuery($validated)
                ->additional(['success' => true, 'message' => 'Success'])
                ->response($request)
                ->getData(true);
        });

        return $this->cache->toHttpResponse($request, $entry);
    }

    public function adminIndex(IndexProductsRequest $request): AnonymousResourceCollection
    {
        $products = $this->products->index($request->validated(), admin: true);

        return ProductResource::collection($products)->withQuery($request->validated())->additional(['success' => true, 'message' => 'Success']);
    }

    public function show(Request $request, string $key): JsonResponse|Response
    {
        $type = $request->query('type');
        $normalizedType = is_string($type) ? $type : null;
        $rawFields = is_string($request->query('fields')) ? $request->query('fields') : null;
        $invalidFields = ProductResource::invalidFields($rawFields, allowAdmin: false);
        if ($invalidFields !== []) {
            abort(422, 'Trường không hợp lệ: '.implode(', ', $invalidFields));
        }
        $selectedFields = ProductResource::parseFields($rawFields, allowAdmin: false);

        $entry = $this->cache->rememberDetail($key, $normalizedType, function () use ($request, $key, $normalizedType, $selectedFields): array {
            $product = $this->products->show($key, $normalizedType, $selectedFields);

            return ProductResource::make($product)
                ->additional(['success' => true, 'message' => 'Success'])
                ->response($request)
                ->getData(true);
        }, $selectedFields);

        return $this->cache->toHttpResponse($request, $entry);
    }

    public function adminShow(int $id): ProductResource
    {
        return ProductResource::make($this->products->adminShow($id))->additional(['success' => true, 'message' => 'Success']);
    }

    public function store(SaveProductRequest $request): JsonResponse
    {
        $product = $this->products->create(
            $request->safe()->except('image'),
            $request->file('image'),
            $request->user()?->id,
        );

        return ProductResource::make($product)->additional(['success' => true, 'message' => 'Đã tạo sản phẩm.'])
            ->response()->setStatusCode(201);
    }

    public function update(SaveProductRequest $request, int $id): ProductResource
    {
        $product = $this->products->update($id, $request->validated());

        return ProductResource::make($product)->additional(['success' => true, 'message' => 'Đã lưu sản phẩm.']);
    }

    public function destroy(int $id): Response
    {
        $this->products->delete($id);

        return response()->noContent();
    }

    public function upload(UploadProductImageRequest $request, int $id): ProductResource
    {
        $product = $this->products->upload($id, $request->file('image'), $request->boolean('primary'));

        return ProductResource::make($product)->additional(['success' => true, 'message' => 'Đã lưu ảnh.']);
    }

    public function media(string $filename): StreamedResponse
    {
        $path = 'local/products/webp/'.$filename;
        abort_unless(Storage::disk('public')->exists($path), 404);

        return Storage::disk('public')->response($path, $filename, [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}
