<?php

namespace App\Services\Catalog;

use App\Models\Category;
use App\Repositories\Catalog\CategoryRepository;
use Illuminate\Pagination\LengthAwarePaginator;

class CategoryService
{
    public function __construct(private readonly CategoryRepository $categories) {}

    /** @return LengthAwarePaginator<int, Category> */
    public function listActive(int $page, int $perPage): LengthAwarePaginator
    {
        return $this->categories->paginateActive($page, $perPage);
    }
}
