<?php

namespace App\Repositories\AdminDashboard;

use App\Models\Brand;
use App\Models\Category;
use Illuminate\Database\Eloquent\Collection;

class CatalogAdminRepository
{
    public function listCategories(): Collection
    {
        return Category::query()
            ->withCount('products')
            ->orderBy('name')
            ->get();
    }

    public function findCategory(int $id): ?Category
    {
        return Category::query()->withCount('products')->find($id);
    }

    public function categorySlugExists(string $slug, ?int $ignoreId = null): bool
    {
        return Category::query()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
    }

    public function createCategory(array $attributes): Category
    {
        return Category::query()->create($attributes)->loadCount('products');
    }

    public function updateCategory(Category $category, array $attributes): Category
    {
        $category->update($attributes);

        return $category->refresh()->loadCount('products');
    }

    public function categoryHasProducts(Category $category): bool
    {
        return $category->products()->withTrashed()->exists();
    }

    public function deleteCategory(Category $category): void
    {
        $category->delete();
    }

    public function listBrands(): Collection
    {
        return Brand::query()
            ->withCount('products')
            ->orderBy('name')
            ->get();
    }

    public function findBrand(int $id): ?Brand
    {
        return Brand::query()->withCount('products')->find($id);
    }

    public function brandSlugExists(string $slug, ?int $ignoreId = null): bool
    {
        return Brand::query()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
    }

    public function createBrand(array $attributes): Brand
    {
        return Brand::query()->create($attributes)->loadCount('products');
    }

    public function updateBrand(Brand $brand, array $attributes): Brand
    {
        $brand->update($attributes);

        return $brand->refresh()->loadCount('products');
    }

    public function brandHasProducts(Brand $brand): bool
    {
        return $brand->products()->withTrashed()->exists();
    }

    public function deleteBrand(Brand $brand): void
    {
        $brand->delete();
    }
}
