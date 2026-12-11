<?php

namespace App\Services\PhotoBooth;

use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothFrameCategory;
use App\Models\User;
use App\Repositories\PhotoBooth\FrameCategoryRepository;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class FrameCategoryService
{
    public function __construct(
        private readonly FrameCategoryRepository $categories,
    ) {}

    public function listPublic(): Collection
    {
        return $this->categories->listActive();
    }

    public function listAdmin(User $actor): Collection
    {
        Gate::forUser($actor)->authorize('viewAny', PhotoBoothFrame::class);

        return $this->categories->listAll();
    }

    public function create(User $actor, array $validated): PhotoBoothFrameCategory
    {
        Gate::forUser($actor)->authorize('create', PhotoBoothFrame::class);

        $slug = $this->uniqueSlug($validated['slug'] ?? $validated['name']);

        return $this->categories->create([
            'name' => trim($validated['name']),
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
        ]);
    }

    public function update(User $actor, int $id, array $validated): PhotoBoothFrameCategory
    {
        Gate::forUser($actor)->authorize('create', PhotoBoothFrame::class);

        $category = $this->categories->findById($id);
        if (! $category) {
            throw new NotFoundHttpException('Không tìm thấy danh mục khung ảnh.');
        }

        $attributes = [];
        if (array_key_exists('name', $validated)) {
            $attributes['name'] = trim($validated['name']);
        }
        if (array_key_exists('slug', $validated) || array_key_exists('name', $validated)) {
            $base = $validated['slug'] ?? $validated['name'] ?? $category->slug;
            $attributes['slug'] = $this->uniqueSlug($base, $category->id);
        }
        if (array_key_exists('description', $validated)) {
            $attributes['description'] = $validated['description'];
        }
        if (array_key_exists('is_active', $validated)) {
            $attributes['is_active'] = (bool) $validated['is_active'];
        }
        if (array_key_exists('sort_order', $validated)) {
            $attributes['sort_order'] = (int) $validated['sort_order'];
        }

        return $this->categories->update($category, $attributes);
    }

    public function delete(User $actor, int $id): void
    {
        Gate::forUser($actor)->authorize('manageSettings', PhotoBoothFrame::class);

        $category = $this->categories->findById($id);
        if (! $category) {
            throw new NotFoundHttpException('Không tìm thấy danh mục khung ảnh.');
        }

        if ($this->categories->hasFrames($category)) {
            throw ValidationException::withMessages([
                'category' => ['Không thể xóa danh mục đang có khung ảnh sử dụng.'],
            ]);
        }

        $this->categories->delete($category);
    }

    private function uniqueSlug(string $source, ?int $ignoreId = null): string
    {
        $base = Str::slug($source) ?: 'category';
        $slug = $base;
        $suffix = 2;

        while ($this->categories->existsBySlug($slug, $ignoreId)) {
            $slug = $base.'-'.$suffix;
            $suffix++;
        }

        return $slug;
    }
}
