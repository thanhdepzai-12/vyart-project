<?php

namespace App\Services\Catalog;

use App\Models\ProductReview;
use App\Repositories\Catalog\ProductRepository;
use App\Repositories\Catalog\ProductReviewRepository;

class ProductReviewService
{
    public function __construct(
        private readonly ProductRepository $products,
        private readonly ProductReviewRepository $reviews,
    ) {}

    public function index(int $productId, int $page, ?int $userId): array
    {
        $product = $this->products->findPublic((string) $productId, null);
        $counts = $this->reviews->counts($product->id) + array_fill(1, 5, 0);
        $total = array_sum($counts);
        $points = 0;
        foreach ($counts as $rating => $count) {
            $points += $rating * $count;
        }

        return [
            'reviews' => $this->reviews->paginate($product->id, $page),
            'mine' => $userId === null ? null : $this->reviews->forUser($product->id, $userId),
            'summary' => [
                'average' => $total ? round($points / $total, 1) : null,
                'count' => $total,
                'distribution' => $counts,
            ],
        ];
    }

    public function save(int $productId, int $userId, array $data): ProductReview
    {
        $product = $this->products->findPublic((string) $productId, null);

        return $this->reviews->save($product->id, $userId, $data);
    }
}
