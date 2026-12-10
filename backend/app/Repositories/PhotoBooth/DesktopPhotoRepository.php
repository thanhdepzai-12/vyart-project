<?php

namespace App\Repositories\PhotoBooth;

use App\Models\DesktopPhoto;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

class DesktopPhotoRepository
{
    public function paginate(int $owner, string $prefix, ?string $date): LengthAwarePaginator
    {
        return $this->gallery($owner, $prefix)
            ->when($date, fn ($query) => $query->where('photo_date', $date))
            ->orderByDesc('id')->paginate(24);
    }

    public function byUpload(int $owner, string $prefix, string $uploadId): ?DesktopPhoto
    {
        return $this->gallery($owner, $prefix)->where('upload_id', $uploadId)->first();
    }

    public function owned(int $owner, string $prefix, int $id, bool $lock = false): DesktopPhoto
    {
        return $this->gallery($owner, $prefix)
            ->when($lock, fn ($query) => $query->lockForUpdate())->findOrFail($id);
    }

    public function create(array $attributes): DesktopPhoto
    {
        return DesktopPhoto::query()->create($attributes);
    }

    public function shared(int $id, bool $allowLocal): DesktopPhoto
    {
        return DesktopPhoto::query()->where(fn ($query) => $query
            ->where('object_key', 'like', 'desktop/photos/%')
            ->when($allowLocal, fn ($paths) => $paths->orWhere('object_key', 'like', 'desktop/photo-tests/%')))
            ->findOrFail($id);
    }

    public function delete(DesktopPhoto $photo): void
    {
        $photo->delete();
    }

    private function gallery(int $owner, string $prefix): Builder
    {
        return DesktopPhoto::query()->where('user_id', $owner)->where('object_key', 'like', $prefix.'/%');
    }
}
