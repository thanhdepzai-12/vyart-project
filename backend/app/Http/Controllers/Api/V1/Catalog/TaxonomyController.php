<?php

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Resources\Catalog\TaxonomyResource;
use App\Services\Catalog\CatalogCacheService;
use App\Services\Catalog\TaxonomyService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class TaxonomyController
{
    public function __construct(
        private readonly TaxonomyService $taxonomies,
        private readonly CatalogCacheService $cache,
    ) {}

    public function brands(Request $request): JsonResponse|Response
    {
        $entry = $this->cache->rememberBrands(function () use ($request): array {
            return TaxonomyResource::collection($this->taxonomies->brands())
                ->additional(['success' => true, 'message' => 'Success'])
                ->response($request)
                ->getData(true);
        });

        return $this->cache->toHttpResponse($request, $entry);
    }
}
