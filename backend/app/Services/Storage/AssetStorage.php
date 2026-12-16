<?php

namespace App\Services\Storage;

use Illuminate\Filesystem\AwsS3V3Adapter;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\HeaderUtils;

class AssetStorage
{
    public function store(UploadedFile $file, string $prefix, bool $private = false, ?string $disk = null): string
    {
        $key = Storage::disk($disk ?? $this->disk($private))->putFileAs($prefix, $file,
            Str::uuid().'.'.($file->guessExtension() ?: 'bin'));

        if ($key === false) {
            throw new RuntimeException('Không thể lưu tệp. Vui lòng thử lại.');
        }

        return $key;
    }

    /**
     * Stream a local file into the target storage disk without buffering the full payload in PHP memory.
     */
    public function storeFromPath(string $localPath, string $prefix, string $extension = 'bin', bool $private = false, ?string $disk = null): string
    {
        $cleanExt = preg_replace('/[^a-z0-9]/i', '', strtolower($extension)) ?: 'bin';
        $key = trim($prefix, '/').'/'.Str::uuid().'.'.$cleanExt;
        $stream = fopen($localPath, 'rb');
        if ($stream === false) {
            throw new RuntimeException('Không thể đọc tệp tạm để lưu lên kho.');
        }

        try {
            $ok = Storage::disk($disk ?? $this->disk($private))->writeStream($key, $stream);
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }

        if ($ok === false) {
            throw new RuntimeException('Không thể lưu tệp lên kho lưu trữ. Vui lòng thử lại.');
        }

        return $key;
    }

    public function remove(string $key, bool $private = false, ?string $disk = null): void
    {
        if ($disk === null && ! $private && str_starts_with($key, 'local/')) {
            Storage::disk('public')->delete($key);

            return;
        }

        $targetDisk = Storage::disk($disk ?? $this->disk($private));
        if ($targetDisk instanceof AwsS3V3Adapter) {
            $config = $targetDisk->getConfig();
            if (empty($config['key']) || empty($config['secret'])) {
                return;
            }
        }

        $targetDisk->delete($key);
    }

    public function storePublicWebp(string $key, string $contents): string
    {
        if (! $this->canWritePublicR2()) {
            $localKey = str_starts_with($key, 'local/') ? $key : 'local/'.ltrim($key, '/');
            if (! Storage::disk('public')->put($localKey, $contents)) {
                throw new RuntimeException('Không thể lưu ảnh WebP vào kho cục bộ. Vui lòng thử lại.');
            }

            return $localKey;
        }

        $disk = Storage::disk($this->disk(false));
        if (! $disk->put($key, $contents, [
            'ContentType' => 'image/webp',
            'CacheControl' => 'public, max-age=31536000, immutable',
        ])) {
            throw new RuntimeException('Không thể lưu ảnh WebP. Vui lòng thử lại.');
        }

        return $key;
    }

    private function canWritePublicR2(): bool
    {
        $disk = Storage::disk($this->disk(false));
        if (! ($disk instanceof AwsS3V3Adapter)) {
            return true;
        }

        $config = $disk->getConfig();

        return ! empty($config['key'])
            && ! empty($config['secret'])
            && ! empty($config['bucket'])
            && ! empty($config['endpoint']);
    }

    public function temporaryUrl(string $key, ?string $filename = null): string
    {
        return Storage::disk($this->disk(true))->temporaryUrl($key, now()->addMinutes(5), [
            'ResponseContentDisposition' => $filename ? HeaderUtils::makeDisposition('attachment', $filename, 'myfcam-installer.'.pathinfo($key, PATHINFO_EXTENSION)) : 'attachment',
        ]);
    }

    private function disk(bool $private): string
    {
        return $private ? 'r2_private' : 'r2_public';
    }
}
