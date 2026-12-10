<?php

namespace App\Repositories\Catalog;

use App\Models\Category;
use Illuminate\Pagination\LengthAwarePaginator;

class CategoryRepository
{
    /** @return LengthAwarePaginator<int, Category> */
    public function paginateActive(int $page, int $perPage): LengthAwarePaginator
    {
        return Category::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->orderBy('id')
            ->paginate(perPage: $perPage, page: $page);
    }
}
