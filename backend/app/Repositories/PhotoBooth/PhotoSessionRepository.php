<?php

namespace App\Repositories\PhotoBooth;

use App\Models\PhotoBoothSession;

class PhotoSessionRepository
{
    public function create(array $attributes): PhotoBoothSession
    {
        return PhotoBoothSession::query()->create($attributes);
    }

    public function findById(int $id): ?PhotoBoothSession
    {
        return PhotoBoothSession::query()->with('frame')->find($id);
    }

    public function findByIdForUpdate(int $id): ?PhotoBoothSession
    {
        return PhotoBoothSession::query()->lockForUpdate()->find($id);
    }

    public function save(PhotoBoothSession $session): PhotoBoothSession
    {
        $session->save();

        return $session->refresh();
    }
}
