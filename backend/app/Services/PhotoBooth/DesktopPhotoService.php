<?php

namespace App\Services\PhotoBooth;

use App\Models\DesktopPhoto;
use App\Repositories\PhotoBooth\DesktopPhotoRepository;
use App\Repositories\Software\SoftwareRepository;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Ramsey\Uuid\Uuid;
use Throwable;

class DesktopPhotoService
{
    public function __construct(
        private readonly DesktopPhotoRepository $photos,
        private readonly SoftwareRepository $software,
        private readonly PhotoImageCodec $codec,
    ) {}

    public function list(array $credentials, ?string $date, bool $local = false): LengthAwarePaginator
    {
        $owner = $this->owner($credentials, $local);
        $disk = $this->disk($local);

        return $this->photos->paginate($owner, $this->prefix($owner, $local), $date)
            ->through(fn (DesktopPhoto $photo) => $this->withUrl($disk, $photo, $local));
    }

    public function save(array $input, UploadedFile $file, bool $local = false): DesktopPhoto
    {
        $owner = $this->owner($input, $local);
        $disk = $this->disk($local);
        $prefix = $this->prefix($owner, $local);
        $uploadId = $local
            ? Uuid::uuid5(Uuid::NAMESPACE_URL, 'myfcam:desktop-photo-test:'.$input['upload_id'])->toString()
            : $input['upload_id'];
        $objectKey = null;

        try {
            $photo = DB::transaction(function () use ($input, $file, $owner, $disk, $local, $prefix, $uploadId, &$objectKey): DesktopPhoto {
                $this->software->lockUser($owner);
                abort_unless($this->owner($input, $local) === $owner, 403);
                $existing = $this->photos->byUpload($owner, $prefix, $uploadId);
                if ($existing) {
                    return $existing;
                }

                $day = now('Asia/Ho_Chi_Minh')->toDateString();
                $folder = $prefix.'/'.$day;
                $source = file_get_contents($file->getRealPath());
                abort_if($source === false, 422, 'Không thể đọc nội dung ảnh.');
                $webp = $this->codec->losslessWebP($source);
                $name = 'myfcam-'.Str::uuid().'.webp';
                $objectKey = $folder.'/'.$name;
                abort_unless($disk->put($objectKey, $webp, ['ContentType' => 'image/webp']), 503, 'Không thể lưu ảnh vào kho riêng.');

                return $this->photos->create([
                    'user_id' => $owner,
                    'upload_id' => $uploadId,
                    'object_key' => $objectKey,
                    'file_size' => strlen($webp),
                    'photo_date' => $day,
                ]);
            });
        } catch (Throwable $error) {
            if ($objectKey !== null) {
                try {
                    $disk->delete($objectKey);
                } catch (Throwable $cleanupError) {
                    report($cleanupError);
                }
            }
            throw $error;
        }

        $page = URL::temporarySignedRoute('desktop.photos.share', now()->addMinutes(5), ['id' => $photo->id], absolute: false);
        $photo->share_url = $local ? url($page) : rtrim(config('app.url'), '/').$page;
        $photo->newly_saved = $photo->wasRecentlyCreated;

        return $this->withUrl($disk, $photo, $local, attachment: true);
    }

    public function download(array $credentials, int $id, bool $local = false): DesktopPhoto
    {
        $owner = $this->owner($credentials, $local);
        $photo = $this->photos->owned($owner, $this->prefix($owner, $local), $id);

        $relative = URL::temporarySignedRoute('desktop.photos.share.image', now()->addMinutes(5), [
            'id' => $photo->id,
            'download' => 1,
            'format' => $credentials['format'] ?? 'png',
        ], absolute: false);
        $photo->temporary_url = $local ? url($relative) : rtrim(config('app.url'), '/').$relative;
        $photo->local_gallery = $local;

        return $photo;
    }

    public function delete(array $credentials, int $id, bool $local = false): void
    {
        $owner = $this->owner($credentials, $local);
        DB::transaction(function () use ($owner, $id, $local): void {
            $photo = $this->photos->owned($owner, $this->prefix($owner, $local), $id, lock: true);
            abort_unless($this->disk($local)->delete($photo->object_key), 503, 'Không thể xóa ảnh trong kho riêng.');
            $this->photos->delete($photo);
        });
    }

    public function shared(int $id, bool $allowLocal): DesktopPhoto
    {
        return $this->photos->shared($id, $allowLocal);
    }

    public function openShared(DesktopPhoto $photo)
    {
        $local = str_starts_with($photo->object_key, 'desktop/photo-tests/');
        $stream = $this->disk($local)->readStream($photo->object_key);
        abort_unless(is_resource($stream), 404);

        return $stream;
    }

    public function exportShared(DesktopPhoto $photo, string $format): string
    {
        $local = str_starts_with($photo->object_key, 'desktop/photo-tests/');
        $source = $this->disk($local)->get($photo->object_key);
        abort_if($source === null, 404, 'Không tìm thấy ảnh.');

        return $this->codec->export($source, $format);
    }

    private function prefix(int $owner, bool $local): string
    {
        return ($local ? 'desktop/photo-tests/' : 'desktop/photos/').$owner;
    }

    private function owner(array $credentials, bool $local): int
    {
        $license = $this->software->desktopPhotoLicense(
            hash('sha256', $credentials['license_key']),
            hash('sha256', $credentials['device']),
            $local,
        );
        abort_unless($license, 403, $local
            ? 'Hãy kích hoạt mã của gói dùng thử còn hiệu lực hoặc gói Photo Booth Desktop đã thanh toán.'
            : 'Kho ảnh yêu cầu gói Photo Booth Desktop còn hiệu lực, đã thanh toán và bật quyền chụp lưu ảnh. Hãy kiểm tra gói bản quyền trên VYART.');

        return (int) $license->user_id;
    }

    private function disk(bool $local): Filesystem
    {
        if ($local) {
            return Storage::disk('local');
        }

        $config = config('filesystems.disks.r2_desktop_photos');
        abort_unless(! empty($config['bucket']) && ! empty($config['endpoint']) && ! empty($config['key']) && ! empty($config['secret'])
            && $config['bucket'] !== config('filesystems.disks.r2_public.bucket'), 503, 'Kho ảnh riêng R2 của MYFCam chưa được cấu hình.');

        return Storage::disk('r2_desktop_photos');
    }

    private function withUrl(Filesystem $disk, DesktopPhoto $photo, bool $local, bool $attachment = false): DesktopPhoto
    {
        $options = ['ResponseCacheControl' => 'private, no-store'];
        if ($attachment) {
            $options['ResponseContentDisposition'] = 'attachment; filename="'.basename($photo->object_key).'"';
        }
        $photo->temporary_url = $disk->temporaryUrl($photo->object_key, now()->addMinutes(5), $options);
        $photo->local_gallery = $local;

        return $photo;
    }
}
