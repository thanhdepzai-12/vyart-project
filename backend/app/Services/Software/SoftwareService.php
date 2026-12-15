<?php

namespace App\Services\Software;

use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwareRelease;
use App\Repositories\Software\SoftwareRepository;
use App\Services\Storage\AssetStorage;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SoftwareService
{
    public function __construct(
        private readonly SoftwareRepository $software,
        private readonly AssetStorage $assets,
    ) {}

    public function index(bool $admin, ?string $slug = null): LengthAwarePaginator
    {
        return $this->software->catalog($admin, $slug);
    }

    public function save(?int $id, array $attributes): SoftwareProduct
    {
        try {
            return $this->software->saveProduct($id, $attributes);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['slug' => 'Đường dẫn đã tồn tại.']);
        }
    }

    public function createAccessKeyPlan(array $data): SoftwarePlan
    {
        $attributes = $this->normalizePlan($data, allowReassign: false);

        return DB::transaction(function () use ($attributes): SoftwarePlan {
            $product = $this->software->primaryDesktopProduct();

            return $this->software->createPlan($product->id, $attributes);
        }, 3);
    }

    public function plan(int $id, array $data, bool $create = false): SoftwarePlan
    {
        $planId = isset($data['plan_id']) ? (int) $data['plan_id'] : null;
        $attributes = $this->normalizePlan($data, allowReassign: $planId !== null);

        return DB::transaction(function () use ($id, $planId, $attributes, $create): SoftwarePlan {
            if ($planId !== null) {
                return $this->software->updatePlan($planId, $attributes, $id);
            }

            return $create
                ? $this->software->createPlan($id, $attributes)
                : $this->software->savePlanByKind($id, $attributes);
        }, 3);
    }

    public function updatePlan(int $planId, array $data): SoftwarePlan
    {
        $attributes = $this->normalizePlan($data, allowReassign: true);

        return DB::transaction(fn (): SoftwarePlan => $this->software->updatePlan($planId, $attributes), 3);
    }

    public function deletePlan(int $planId): void
    {
        DB::transaction(function () use ($planId): void {
            $this->software->deletePlan($planId);
        }, 3);
    }

    private function normalizePlan(array $data, bool $allowReassign): array
    {
        if (in_array($data['kind'], ['free', 'trial'], true) !== ((int) $data['price'] === 0)) {
            throw ValidationException::withMessages(['price' => 'Gói miễn phí hoặc dùng thử phải có giá 0đ; gói trả phí phải có giá lớn hơn 0đ.']);
        }
        $rawDuration = $data['duration_days'] ?? null;
        $positiveDuration = $rawDuration !== null && (int) $rawDuration > 0 ? (int) $rawDuration : null;
        $data['duration_days'] = match ($data['kind']) {
            'monthly' => $positiveDuration ?? 30,
            'yearly' => $positiveDuration ?? 365,
            'trial', 'free' => $positiveDuration,
            default => null,
        };
        $data['allow_photo_storage'] = array_key_exists('allow_photo_storage', $data) && $data['allow_photo_storage'] !== null
            ? (bool) $data['allow_photo_storage']
            : true;
        if (($data['features'] ?? null) === []) {
            $data['features'] = null;
        }
        if ($allowReassign && ! empty($data['target_product_id'])) {
            $data['software_product_id'] = (int) $data['target_product_id'];
        }
        unset($data['plan_id'], $data['target_product_id']);

        return $data;
    }

    public function release(int $id, UploadedFile $file, array $data): SoftwareRelease
    {
        $privateR2 = config('filesystems.disks.r2_private');
        $disk = (empty($privateR2['key']) || empty($privateR2['secret'])) ? 'local' : 'r2_private';
        $key = $this->assets->store($file, 'software/releases', disk: $disk);
        try {
            $name = Str::limit(str_replace(['/', '\\', '%', "\r", "\n"], '-', $file->getClientOriginalName()), 200, '');

            return $this->software->addRelease($id, $data + ['object_key' => $key, 'file_name' => $name]);
        } catch (\Throwable $error) {
            $this->assets->remove($key, disk: $disk);
            if ($error instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['version' => 'Phiên bản đã tồn tại cho hệ điều hành này.']);
            }
            throw $error;
        }
    }

    /**
     * Initialize a chunked release upload so large installers bypass shared-hosting POST body limits.
     *
     * @return array{upload_id: string, chunk_size: int}
     */
    public function initChunkedRelease(int $productId, array $data): array
    {
        $product = SoftwareProduct::query()->findOrFail($productId);
        $exists = $product->releases()
            ->where('version', $data['version'])
            ->where('platform', $data['platform'])
            ->exists();
        if ($exists) {
            throw ValidationException::withMessages(['version' => 'Phiên bản đã tồn tại cho hệ điều hành này.']);
        }

        $uploadId = (string) Str::uuid();
        $dir = $this->chunkDir($uploadId);
        $disk = Storage::disk('local');
        $disk->makeDirectory($dir);

        $safeName = Str::limit(str_replace(['/', '\\', '%', "\r", "\n"], '-', (string) $data['file_name']), 200, '');
        $meta = [
            'product_id' => $productId,
            'version' => (string) $data['version'],
            'platform' => (string) $data['platform'],
            'notes' => isset($data['notes']) ? (string) $data['notes'] : null,
            'is_public_free' => (bool) $data['is_public_free'],
            'is_published' => (bool) $data['is_published'],
            'file_name' => $safeName,
            'extension' => strtolower((string) pathinfo($safeName, PATHINFO_EXTENSION)),
            'total_size' => (int) $data['total_size'],
            'total_chunks' => (int) $data['total_chunks'],
            'created_at' => now()->toIso8601String(),
        ];
        $disk->put($dir.'/meta.json', json_encode($meta, JSON_UNESCAPED_UNICODE));

        return [
            'upload_id' => $uploadId,
            'chunk_size' => 4 * 1024 * 1024,
        ];
    }

    public function storeReleaseChunk(int $productId, string $uploadId, int $chunkIndex, UploadedFile $chunk): array
    {
        $meta = $this->readChunkMeta($productId, $uploadId);
        abort_if($chunkIndex < 0 || $chunkIndex >= (int) $meta['total_chunks'], 422, 'Thứ tự mảnh tải lên không hợp lệ.');

        $dir = $this->chunkDir($uploadId);
        Storage::disk('local')->putFileAs($dir, $chunk, sprintf('part-%05d.bin', $chunkIndex));

        return [
            'upload_id' => $uploadId,
            'chunk_index' => $chunkIndex,
            'received' => true,
        ];
    }

    public function completeChunkedRelease(int $productId, string $uploadId): SoftwareRelease
    {
        $meta = $this->readChunkMeta($productId, $uploadId);
        $dir = $this->chunkDir($uploadId);
        $localDisk = Storage::disk('local');
        $totalChunks = (int) $meta['total_chunks'];
        $assembledRel = $dir.'/assembled.bin';
        $assembledAbs = $localDisk->path($assembledRel);

        $out = fopen($assembledAbs, 'wb');
        if ($out === false) {
            throw new \RuntimeException('Không thể ghép tệp cài đặt tạm thời.');
        }

        $totalWritten = 0;
        try {
            for ($i = 0; $i < $totalChunks; $i++) {
                $partRel = $dir.'/'.sprintf('part-%05d.bin', $i);
                abort_unless($localDisk->fileExists($partRel), 422, "Thiếu phần dữ liệu #{$i}. Vui lòng tải lại.");
                $in = fopen($localDisk->path($partRel), 'rb');
                if ($in === false) {
                    throw new \RuntimeException("Không thể đọc phần dữ liệu #{$i}.");
                }
                try {
                    $copied = stream_copy_to_stream($in, $out);
                    $totalWritten += is_int($copied) ? $copied : 0;
                } finally {
                    fclose($in);
                }
            }
        } finally {
            fclose($out);
        }

        if ($totalWritten <= 0 || $totalWritten > 200 * 1024 * 1024) {
            $localDisk->deleteDirectory($dir);
            throw ValidationException::withMessages(['installer' => 'Dung lượng tệp cài đặt không hợp lệ (tối đa 200 MB).']);
        }

        $privateR2 = config('filesystems.disks.r2_private');
        $targetDisk = (empty($privateR2['key']) || empty($privateR2['secret'])) ? 'local' : 'r2_private';
        $key = $this->assets->storeFromPath(
            localPath: $assembledAbs,
            prefix: 'software/releases',
            extension: (string) ($meta['extension'] ?: 'bin'),
            disk: $targetDisk,
        );

        try {
            $release = $this->software->addRelease($productId, [
                'version' => $meta['version'],
                'platform' => $meta['platform'],
                'notes' => $meta['notes'],
                'is_public_free' => (bool) $meta['is_public_free'],
                'is_published' => (bool) $meta['is_published'],
                'object_key' => $key,
                'file_name' => $meta['file_name'],
            ]);
            $localDisk->deleteDirectory($dir);

            return $release;
        } catch (\Throwable $error) {
            $this->assets->remove($key, disk: $targetDisk);
            $localDisk->deleteDirectory($dir);
            if ($error instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['version' => 'Phiên bản đã tồn tại cho hệ điều hành này.']);
            }
            throw $error;
        }
    }

    private function chunkDir(string $uploadId): string
    {
        return 'software/chunks/'.$uploadId;
    }

    private function readChunkMeta(int $productId, string $uploadId): array
    {
        $metaPath = $this->chunkDir($uploadId).'/meta.json';
        $localDisk = Storage::disk('local');
        abort_unless($localDisk->fileExists($metaPath), 404, 'Phiên tải lên không tồn tại hoặc đã hết hạn.');
        $meta = json_decode((string) $localDisk->get($metaPath), true);
        abort_unless(is_array($meta) && (int) ($meta['product_id'] ?? 0) === $productId, 404, 'Phiên tải lên không hợp lệ.');

        return $meta;
    }

    public function cover(int $id, UploadedFile $file): SoftwareProduct
    {
        $key = $this->assets->store($file, 'software/covers');
        try {
            [$product, $oldKey] = DB::transaction(function () use ($id, $key): array {
                $current = $this->software->lockProduct($id);

                return [$this->software->saveProduct($id, ['cover_object_key' => $key]), $current->cover_object_key];
            }, 3);
        } catch (\Throwable $error) {
            $this->assets->remove($key);
            throw $error;
        }
        if ($oldKey) {
            try {
                $this->assets->remove($oldKey);
            } catch (\Throwable $error) {
                report($error);
            }
        }

        return $product;
    }

    public function publish(int $id, bool $published): SoftwareRelease
    {
        return $this->software->publish($id, $published);
    }

    public function deleteRelease(int $id): void
    {
        DB::transaction(function () use ($id): void {
            $release = $this->software->lockRelease($id);
            $objectKey = $release->object_key;

            if ($objectKey !== '') {
                if (Storage::disk('local')->fileExists($objectKey)) {
                    Storage::disk('local')->delete($objectKey);
                }
                $this->assets->remove($objectKey, private: true);
            }

            $this->software->deleteReleaseRecord($release);
        }, 3);
    }

    /**
     * Remove orphaned installer objects under software/releases/ that are no longer referenced by any release row.
     *
     * @return array{deleted_count: int, freed_bytes: int}
     */
    public function purgeOrphanedReleaseFiles(): array
    {
        $known = array_flip($this->software->allReleaseObjectKeys());
        $deletedCount = 0;
        $freedBytes = 0;

        $disks = ['local'];
        $privateR2 = config('filesystems.disks.r2_private');
        if (! empty($privateR2['key']) && ! empty($privateR2['secret']) && ! empty($privateR2['bucket'])) {
            $disks[] = 'r2_private';
        }

        foreach ($disks as $diskName) {
            $disk = Storage::disk($diskName);
            $files = $disk->files('software/releases');
            foreach ($files as $key) {
                if (isset($known[$key])) {
                    continue;
                }
                $size = 0;
                try {
                    $size = (int) $disk->size($key);
                } catch (\Throwable) {
                    $size = 0;
                }
                if ($disk->delete($key)) {
                    $deletedCount++;
                    $freedBytes += max(0, $size);
                }
            }
        }

        return [
            'deleted_count' => $deletedCount,
            'freed_bytes' => $freedBytes,
        ];
    }

    public function downloads(int $userId): LengthAwarePaginator
    {
        return $this->software->downloadableReleases($userId);
    }

    public function download(int $userId, int $id): string
    {
        $release = $this->software->release($id);
        $license = $release->is_public_free ? null : $this->software->activeLicense($release->software_product_id, $userId);
        abort_unless($release->is_public_free || $license, 403, 'Bạn cần bản quyền đang hoạt động.');

        $url = $this->hasLocalInstaller($release)
            ? URL::temporarySignedRoute('software.download.local', now()->addMinutes(5), ['id' => $release->id])
            : $this->assets->temporaryUrl($release->object_key, $release->file_name);
        $this->software->recordDownload($userId, $release, $license);

        return $url;
    }

    public function localInstaller(int $id): array
    {
        $release = $this->software->release($id);
        abort_unless($this->hasLocalInstaller($release), 404);

        return [
            'path' => Storage::disk('local')->path($release->object_key),
            'name' => $release->file_name ?? basename($release->object_key),
        ];
    }

    private function hasLocalInstaller(SoftwareRelease $release): bool
    {
        return Storage::disk('local')->fileExists($release->object_key);
    }
}
