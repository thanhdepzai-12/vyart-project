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

    public function remove(string $key, bool $private = false, ?string $disk = null): void
    {
        Storage::disk($disk ?? $this->disk($private))->delete($key);
    }

    public function storePublicWebp(string $key, string $contents): void
    {
        $disk = Storage::disk($this->disk(false));
        $config = $disk->getConfig();
        if ($disk instanceof AwsS3V3Adapter && (empty($config['key']) || empty($config['secret']))) {
            abort(503, 'Kho ảnh sản phẩm chưa có khóa ghi Cloudflare R2.');
        }

        if (! $disk->put($key, $contents, [
            'ContentType' => 'image/webp',
            'CacheControl' => 'public, max-age=31536000, immutable',
        ])) {
            throw new RuntimeException('Không thể lưu ảnh WebP. Vui lòng thử lại.');
        }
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
