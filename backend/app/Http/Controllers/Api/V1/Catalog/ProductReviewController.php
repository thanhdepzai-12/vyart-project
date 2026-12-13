<?php

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Requests\Catalog\IndexProductReviewsRequest;
use App\Http\Requests\Catalog\SaveProductReviewRequest;
use App\Http\Resources\Catalog\ProductReviewResource;
use App\Services\Catalog\ProductReviewService;
use Illuminate\Http\JsonResponse;

class ProductReviewController
{
    public function __construct(private readonly ProductReviewService $reviews) {}

    public function index(IndexProductReviewsRequest $request, int $product): JsonResponse
    {
        $result = $this->reviews->index($product, $request->integer('page', 1), $request->user('sanctum')?->id);

        return ProductReviewResource::collection($result['reviews'])->additional([
            'success' => true,
            'message' => 'Success',
            'meta' => [
                'summary' => $result['summary'],
                'my_review' => $result['mine'] ? ProductReviewResource::make($result['mine']) : null,
            ],
        ])->response()->header('Cache-Control', 'private, no-store');
    }

    public function update(SaveProductReviewRequest $request, int $product): ProductReviewResource
    {
        $review = $this->reviews->save($product, $request->user()->id, $request->validated());

        return ProductReviewResource::make($review)->additional([
            'success' => true,
            'message' => 'Đã lưu đánh giá.',
        ]);
    }
}
