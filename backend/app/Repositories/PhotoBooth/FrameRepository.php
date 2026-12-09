<?php

namespace App\Repositories\PhotoBooth;

use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothSession;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class FrameRepository
{
    public function paginateActive(array $filters, int $perPage = 24): LengthAwarePaginator
    {
        $query = PhotoBoothFrame::query()
            ->with('category')
            ->where('is_active', true)
            ->whereHas('category', fn ($q) => $q->where('is_active', true));

        if (! empty($filters['category'])) {
            $category = (string) $filters['category'];
            $query->whereHas('category', function ($q) use ($category): void {
                $q->where('slug', $category)
                    ->orWhere('id', ctype_digit($category) ? (int) $category : 0);
            });
        }

        if (! empty($filters['featured'])) {
            $query->where('is_featured', true);
        }

        if (! empty($filters['photo_count'])) {
            $query->where('photo_count', (int) $filters['photo_count']);
        }

        $layout = match ($filters['layout'] ?? null) {
            '4-cut' => [1, 3, 4],
            'grid-2x2' => [8, 11, 4],
            '2-cut' => [12, 19, 2],
            default => null,
        };
        if ($layout) {
            [$width, $height, $photoCount] = $layout;
            $query->where('photo_count', $photoCount)
                ->whereRaw('canvas_width * ? = canvas_height * ?', [$height, $width]);
        }

        if (! empty($filters['search'])) {
            $term = '%'.trim((string) $filters['search']).'%';
            $query->where(function ($q) use ($term): void {
                $q->where('name', 'like', $term)
                    ->orWhere('description', 'like', $term);
            });
        }

        return $query
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    public function findActiveBySlug(string $slug): ?PhotoBoothFrame
    {
        return PhotoBoothFrame::query()
            ->with('category')
            ->where('slug', $slug)
            ->where('is_active', true)
            ->first();
    }

    public function findActiveById(int $id): ?PhotoBoothFrame
    {
        return PhotoBoothFrame::query()
            ->with('category')
            ->where('id', $id)
            ->where('is_active', true)
            ->first();
    }

    public function paginateAdmin(array $filters, int $perPage = 15): LengthAwarePaginator
    {
        $query = PhotoBoothFrame::query()
            ->with('category')
            ->withCount('sessions');

        if (! empty($filters['search'])) {
            $term = '%'.trim((string) $filters['search']).'%';
            $query->where(function ($q) use ($term): void {
                $q->where('name', 'like', $term)
                    ->orWhere('slug', 'like', $term);
            });
        }

        if (! empty($filters['category_id'])) {
            $query->where('category_id', (int) $filters['category_id']);
        }

        if (array_key_exists('is_active', $filters) && $filters['is_active'] !== '' && $filters['is_active'] !== null) {
            $query->where('is_active', filter_var($filters['is_active'], FILTER_VALIDATE_BOOLEAN));
        }

        if (array_key_exists('is_featured', $filters) && $filters['is_featured'] !== '' && $filters['is_featured'] !== null) {
            $query->where('is_featured', filter_var($filters['is_featured'], FILTER_VALIDATE_BOOLEAN));
        }

        $sortBy = in_array($filters['sort_by'] ?? '', ['sort_order', 'created_at', 'name', 'sessions_count'], true)
            ? $filters['sort_by']
            : 'sort_order';
        $sortDir = strtolower((string) ($filters['sort_dir'] ?? 'asc')) === 'desc' ? 'desc' : 'asc';

        if ($sortBy === 'sort_order') {
            $query->orderBy('sort_order', $sortDir)->orderByDesc('id');
        } else {
            $query->orderBy($sortBy, $sortDir);
        }

        return $query->paginate($perPage);
    }

    public function findById(int $id): ?PhotoBoothFrame
    {
        return PhotoBoothFrame::query()
            ->with('category')
            ->withCount('sessions')
            ->find($id);
    }

    public function existsBySlug(string $slug, ?int $ignoreId = null): bool
    {
        return PhotoBoothFrame::query()
            ->withTrashed()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
    }

    public function create(array $attributes): PhotoBoothFrame
    {
        $frame = PhotoBoothFrame::query()->create($attributes);

        return $frame->load('category')->loadCount('sessions');
    }

    public function update(PhotoBoothFrame $frame, array $attributes): PhotoBoothFrame
    {
        $frame->update($attributes);

        return $frame->refresh()->load('category')->loadCount('sessions');
    }

    public function delete(PhotoBoothFrame $frame): void
    {
        $frame->delete();
    }

    public function isObjectKeyReferenced(string $objectKey, ?int $ignoreFrameId = null): bool
    {
        $usedByFrame = PhotoBoothFrame::query()
            ->withTrashed()
            ->when($ignoreFrameId, fn ($q) => $q->where('id', '!=', $ignoreFrameId))
            ->where(function ($q) use ($objectKey): void {
                $q->where('frame_object_key', $objectKey)
                    ->orWhere('thumbnail_object_key', $objectKey);
            })
            ->exists();

        if ($usedByFrame) {
            return true;
        }

        return PhotoBoothSession::query()
            ->where('frame_config_snapshot->frame_object_key', $objectKey)
            ->exists();
    }
}
