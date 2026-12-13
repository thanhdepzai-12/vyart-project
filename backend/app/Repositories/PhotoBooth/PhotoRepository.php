<?php

namespace App\Repositories\PhotoBooth;

use App\Models\PhotoBoothPhoto;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class PhotoRepository
{
    public function create(array $attributes): PhotoBoothPhoto
    {
        $photo = PhotoBoothPhoto::query()->create($attributes);

        return $photo->load('session');
    }

    public function paginateForUser(int $userId, int $perPage = 12): LengthAwarePaginator
    {
        return PhotoBoothPhoto::query()
            ->with('session')
            ->where('user_id', $userId)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    public function findById(int $id): ?PhotoBoothPhoto
    {
        return PhotoBoothPhoto::query()->with('session')->find($id);
    }

    public function delete(PhotoBoothPhoto $photo): void
    {
        $photo->delete();
    }
}
