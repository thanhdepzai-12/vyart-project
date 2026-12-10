<?php

namespace App\Services\AdminDashboard;

use App\Models\Brand;
use App\Models\Category;
use App\Models\User;
use App\Repositories\AdminDashboard\CatalogAdminRepository;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class CatalogAdminService
{
    public function __construct(
        private readonly CatalogAdminRepository $catalog,
        private readonly AdminPermissionService $permissions,
        private readonly AuditLogService $audit,
    ) {}

    public function listCategories(User $actor): Collection
    {
        $this->permissions->authorize($actor, 'catalog.manage');

        return $this->catalog->listCategories();
    }

    public function createCategory(User $actor, array $validated): Category
    {
        $this->permissions->authorize($actor, 'catalog.manage');

        $slug = $this->uniqueCategorySlug($validated['slug'] ?? $validated['name']);
        $category = $this->catalog->createCategory([
            'name' => trim($validated['name']),
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'collection_type' => $validated['collection_type'] ?? 'products',
        ]);

        $this->audit->record($actor, 'catalog', 'category.created', Category::class, $category->id, "Tạo danh mục {$category->name}");

        return $category;
    }

    public function updateCategory(User $actor, int $id, array $validated): Category
    {
        $this->permissions->authorize($actor, 'catalog.manage');

        $category = $this->catalog->findCategory($id);
        if (! $category) {
            throw new NotFoundHttpException('Không tìm thấy danh mục sản phẩm.');
        }

        $attributes = [];
        if (array_key_exists('name', $validated)) {
            $attributes['name'] = trim($validated['name']);
        }
        if (array_key_exists('slug', $validated) || array_key_exists('name', $validated)) {
            $attributes['slug'] = $this->uniqueCategorySlug($validated['slug'] ?? $validated['name'] ?? $category->slug, $category->id);
        }
        if (array_key_exists('description', $validated)) {
            $attributes['description'] = $validated['description'];
        }
        if (array_key_exists('is_active', $validated)) {
            $attributes['is_active'] = (bool) $validated['is_active'];
        }
        if (array_key_exists('collection_type', $validated)) {
            $attributes['collection_type'] = $validated['collection_type'];
        }

        $updated = $this->catalog->updateCategory($category, $attributes);
        $this->audit->record($actor, 'catalog', 'category.updated', Category::class, $updated->id, "Cập nhật danh mục {$updated->name}");

        return $updated;
    }

    public function deleteCategory(User $actor, int $id): void
    {
        $this->permissions->authorizeAdminOnly($actor);

        $category = $this->catalog->findCategory($id);
        if (! $category) {
            throw new NotFoundHttpException('Không tìm thấy danh mục sản phẩm.');
        }
        if ($this->catalog->categoryHasProducts($category)) {
            throw ValidationException::withMessages([
                'category' => ['Không thể xóa danh mục đang có sản phẩm sử dụng.'],
            ]);
        }

        $name = $category->name;
        $this->catalog->deleteCategory($category);
        $this->audit->record($actor, 'catalog', 'category.deleted', Category::class, $id, "Xóa danh mục {$name}");
    }

    public function listBrands(User $actor): Collection
    {
        $this->permissions->authorize($actor, 'catalog.manage');

        return $this->catalog->listBrands();
    }

    public function createBrand(User $actor, array $validated): Brand
    {
        $this->permissions->authorize($actor, 'catalog.manage');

        $slug = $this->uniqueBrandSlug($validated['slug'] ?? $validated['name']);
        $brand = $this->catalog->createBrand([
            'name' => trim($validated['name']),
            'slug' => $slug,
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        $this->audit->record($actor, 'catalog', 'brand.created', Brand::class, $brand->id, "Tạo thương hiệu {$brand->name}");

        return $brand;
    }

    public function updateBrand(User $actor, int $id, array $validated): Brand
    {
        $this->permissions->authorize($actor, 'catalog.manage');

        $brand = $this->catalog->findBrand($id);
        if (! $brand) {
            throw new NotFoundHttpException('Không tìm thấy thương hiệu.');
        }

        $attributes = [];
        if (array_key_exists('name', $validated)) {
            $attributes['name'] = trim($validated['name']);
        }
        if (array_key_exists('slug', $validated) || array_key_exists('name', $validated)) {
            $attributes['slug'] = $this->uniqueBrandSlug($validated['slug'] ?? $validated['name'] ?? $brand->slug, $brand->id);
        }
        if (array_key_exists('is_active', $validated)) {
            $attributes['is_active'] = (bool) $validated['is_active'];
        }

        $updated = $this->catalog->updateBrand($brand, $attributes);
        $this->audit->record($actor, 'catalog', 'brand.updated', Brand::class, $updated->id, "Cập nhật thương hiệu {$updated->name}");

        return $updated;
    }

    public function deleteBrand(User $actor, int $id): void
    {
        $this->permissions->authorizeAdminOnly($actor);

        $brand = $this->catalog->findBrand($id);
        if (! $brand) {
            throw new NotFoundHttpException('Không tìm thấy thương hiệu.');
        }
        if ($this->catalog->brandHasProducts($brand)) {
            throw ValidationException::withMessages([
                'brand' => ['Không thể xóa thương hiệu đang gắn với sản phẩm.'],
            ]);
        }

        $name = $brand->name;
        $this->catalog->deleteBrand($brand);
        $this->audit->record($actor, 'catalog', 'brand.deleted', Brand::class, $id, "Xóa thương hiệu {$name}");
    }

    private function uniqueCategorySlug(string $source, ?int $ignoreId = null): string
    {
        $base = Str::slug($source) ?: 'category';
        $slug = $base;
        $i = 2;
        while ($this->catalog->categorySlugExists($slug, $ignoreId)) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }

    private function uniqueBrandSlug(string $source, ?int $ignoreId = null): string
    {
        $base = Str::slug($source) ?: 'brand';
        $slug = $base;
        $i = 2;
        while ($this->catalog->brandSlugExists($slug, $ignoreId)) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}
