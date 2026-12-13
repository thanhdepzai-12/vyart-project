<?php

namespace App\Repositories\PhotoBooth;

use App\Models\PhotoBoothFrameCategory;
use Illuminate\Database\Eloquent\Collection;

class FrameCategoryRepository
{
    public function listActive(): Collection
    {
        return PhotoBoothFrameCategory::query()
            ->where('is_active', true)
            ->withCount(['frames' => fn ($query) => $query->where('is_active', true)])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function listAll(): Collection
    {
        return PhotoBoothFrameCategory::query()
            ->withCount('frames')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function findById(int $id): ?PhotoBoothFrameCategory
    {
        return PhotoBoothFrameCategory::query()
            ->withCount('frames')
            ->find($id);
    }

    public function existsBySlug(string $slug, ?int $ignoreId = null): bool
    {
        return PhotoBoothFrameCategory::query()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
    }

    public function create(array $attributes): PhotoBoothFrameCategory
    {
        return PhotoBoothFrameCategory::query()->create($attributes);
    }

    public function update(PhotoBoothFrameCategory $category, array $attributes): PhotoBoothFrameCategory
    {
        $category->update($attributes);

        return $category->refresh()->loadCount('frames');
    }

    public function hasFrames(PhotoBoothFrameCategory $category): bool
    {
        return $category->frames()->withTrashed()->exists();
    }

    public function delete(PhotoBoothFrameCategory $category): void
    {
        $category->delete();
    }
}
