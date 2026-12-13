<?php

namespace App\Repositories\Catalog;

use App\Models\ProductReview;
use Illuminate\Pagination\LengthAwarePaginator;

class ProductReviewRepository
{
    public function paginate(int $productId, int $page): LengthAwarePaginator
    {
        return ProductReview::query()->where('product_id', $productId)
            ->with('author:id,name')->latest('updated_at')->orderByDesc('id')
            ->paginate(perPage: 4, page: $page);
    }

    public function counts(int $productId): array
    {
        return ProductReview::query()->where('product_id', $productId)
            ->selectRaw('rating, COUNT(*) AS total')->groupBy('rating')
            ->pluck('total', 'rating')->map(fn ($count) => (int) $count)->all();
    }

    public function forUser(int $productId, int $userId): ?ProductReview
    {
        return ProductReview::query()->where('product_id', $productId)->where('user_id', $userId)
            ->with('author:id,name')->first();
    }

    public function save(int $productId, int $userId, array $data): ProductReview
    {
        return ProductReview::query()->updateOrCreate(
            ['product_id' => $productId, 'user_id' => $userId],
            ['rating' => $data['rating'], 'comment' => $data['comment'] ?? null],
        )->load('author:id,name');
    }
}
