<?php

namespace App\Services\PhotoBooth;

use App\Models\PhotoBoothPhoto;
use App\Models\User;
use App\Repositories\PhotoBooth\PhotoRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class PhotoGalleryService
{
    public function __construct(
        private readonly PhotoRepository $photos,
        private readonly PhotoBoothStorageService $storage,
        private readonly PhotoBoothSettingService $settings,
    ) {}

    public function listForUser(User $user, int $perPage = 12): LengthAwarePaginator
    {
        return $this->photos->paginateForUser($user->id, max(1, min(50, $perPage)));
    }

    public function showForUser(User $user, int $photoId): PhotoBoothPhoto
    {
        $photo = $this->photos->findById($photoId);
        if (! $photo) {
            throw new NotFoundHttpException('Không tìm thấy ảnh.');
        }
        Gate::forUser($user)->authorize('view', $photo);

        return $photo;
    }

    /**
     * @return array{download_url: string, expires_in_minutes: int}
     */
    public function generateDownloadUrl(User $user, int $photoId, string $format = 'png'): array
    {
        $photo = $this->photos->findById($photoId);
        if (! $photo) {
            throw new NotFoundHttpException('Không tìm thấy ảnh.');
        }
        Gate::forUser($user)->authorize('download', $photo);

        $ttl = (int) ($this->settings->getLimits()['presigned_url_ttl_minutes'] ?? 15);
        $url = URL::temporarySignedRoute('profile.photos.export', now()->addMinutes($ttl), [
            'id' => $photo->id,
            'format' => $format,
        ], absolute: false);

        return [
            'download_url' => url($url),
            'expires_in_minutes' => $ttl,
        ];
    }

    public function exportSignedPhoto(int $photoId, string $format): string
    {
        $photo = $this->photos->findById($photoId);
        abort_unless($photo, 404, 'Không tìm thấy ảnh.');

        return $this->storage->exportPrivatePhoto($photo->object_key, $format);
    }

    public function deleteForUser(User $user, int $photoId): void
    {
        $photo = $this->photos->findById($photoId);
        if (! $photo) {
            throw new NotFoundHttpException('Không tìm thấy ảnh.');
        }
        Gate::forUser($user)->authorize('delete', $photo);

        $objectKey = $photo->object_key;

        DB::transaction(function () use ($photo): void {
            $this->photos->delete($photo);
        });

        $this->storage->deletePrivate($objectKey);
    }
}
