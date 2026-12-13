<?php

namespace App\Services\PhotoBooth;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class PhotoBoothStorageService
{
    private const WEBSITE_R2_PREFIX = 'photobooth/website-results';

    public function __construct(private readonly PhotoImageCodec $codec) {}

    public function publicDiskName(): string
    {
        return (string) config('photobooth.disks.public', 'r2_public');
    }

    public function privateDiskName(): string
    {
        return (string) config('photobooth.disks.private', 'r2_private');
    }

    private function diskForResult(string $objectKey): string
    {
        return str_starts_with($objectKey, self::WEBSITE_R2_PREFIX.'/')
            ? 'r2_desktop_photos'
            : $this->privateDiskName();
    }

    /**
     * Validate and store an uploaded PNG frame into the public R2 bucket.
     * Inspects actual binary signature, image dimensions, and alpha transparency.
     *
     * @return array{object_key: string, width: int, height: int, has_transparency: bool}
     */
    public function storeFramePng(UploadedFile $file, array $limits): array
    {
        $realPath = $file->getRealPath();
        if (! $realPath || ! is_readable($realPath)) {
            throw ValidationException::withMessages([
                'frame_file' => ['Không thể đọc tệp khung ảnh đã tải lên.'],
            ]);
        }

        // Verify true PNG magic bytes (89 50 4E 47 0D 0A 1A 0A), never trust extension
        $header = file_get_contents($realPath, false, null, 0, 8);
        if ($header !== "\x89PNG\r\n\x1a\n") {
            throw ValidationException::withMessages([
                'frame_file' => ['Tệp tải lên không phải định dạng PNG hợp lệ.'],
            ]);
        }

        $imageInfo = @getimagesize($realPath);
        if ($imageInfo === false || ($imageInfo[2] ?? null) !== IMAGETYPE_PNG) {
            throw ValidationException::withMessages([
                'frame_file' => ['Không thể phân tích kích thước tệp PNG khung ảnh.'],
            ]);
        }

        $width = (int) $imageInfo[0];
        $height = (int) $imageInfo[1];
        $maxW = (int) ($limits['max_canvas_width'] ?? 4000);
        $maxH = (int) ($limits['max_canvas_height'] ?? 6000);

        if ($width < 200 || $height < 200 || $width > $maxW || $height > $maxH) {
            throw ValidationException::withMessages([
                'frame_file' => ["Kích thước khung PNG ({$width}x{$height}) vượt giới hạn cho phép (200..{$maxW} x 200..{$maxH} px)."],
            ]);
        }

        $hasTransparency = $this->detectPngTransparency($realPath, $width, $height);

        $prefix = trim((string) config('photobooth.paths.frames', 'photobooth/frames'), '/');
        $objectKey = $prefix.'/'.Str::uuid()->toString().'.png';

        $stored = Storage::disk($this->publicDiskName())->putFileAs(
            $prefix,
            $file,
            basename($objectKey),
            ['visibility' => 'public', 'ContentType' => 'image/png'],
        );

        if ($stored === false) {
            throw new \RuntimeException('Không thể lưu tệp khung ảnh lên kho lưu trữ.');
        }

        return [
            'object_key' => $objectKey,
            'width' => $width,
            'height' => $height,
            'has_transparency' => $hasTransparency,
        ];
    }

    public function storeThumbnail(UploadedFile $file): string
    {
        $realPath = $file->getRealPath();
        $imageInfo = $realPath ? @getimagesize($realPath) : false;
        if ($imageInfo === false) {
            throw ValidationException::withMessages([
                'thumbnail_file' => ['Ảnh thumbnail không hợp lệ.'],
            ]);
        }

        $mime = (string) ($imageInfo['mime'] ?? $file->getMimeType());
        $ext = match ($mime) {
            'image/png' => 'png',
            'image/jpeg' => 'jpg',
            'image/webp' => 'webp',
            default => throw ValidationException::withMessages([
                'thumbnail_file' => ['Ảnh thumbnail chỉ hỗ trợ PNG, JPEG hoặc WebP.'],
            ]),
        };

        $prefix = trim((string) config('photobooth.paths.thumbnails', 'photobooth/thumbnails'), '/');
        $filename = Str::uuid()->toString().'.'.$ext;

        $stored = Storage::disk($this->publicDiskName())->putFileAs(
            $prefix,
            $file,
            $filename,
            ['visibility' => 'public', 'ContentType' => $mime],
        );

        if ($stored === false) {
            throw new \RuntimeException('Không thể lưu ảnh thumbnail lên kho lưu trữ.');
        }

        return $prefix.'/'.$filename;
    }

    /**
     * Validate and store customer's final composed photo in the PRIVATE R2 bucket.
     *
     * @return array{object_key: string, mime_type: string, file_size: int, width: int, height: int}
     */
    public function storeResultPhoto(UploadedFile $file, array $limits): array
    {
        $realPath = $file->getRealPath();
        $imageInfo = $realPath ? @getimagesize($realPath) : false;
        if ($imageInfo === false) {
            throw ValidationException::withMessages([
                'photo' => ['Tệp ảnh kết quả không hợp lệ.'],
            ]);
        }

        $mime = (string) ($imageInfo['mime'] ?? '');
        if (! in_array($mime, ['image/png', 'image/jpeg'], true)) {
            throw ValidationException::withMessages(['photo' => ['Ảnh kết quả chỉ hỗ trợ định dạng PNG hoặc JPEG.']]);
        }

        $width = (int) $imageInfo[0];
        $height = (int) $imageInfo[1];
        $maxW = (int) ($limits['max_canvas_width'] ?? 4000);
        $maxH = (int) ($limits['max_canvas_height'] ?? 6000);

        if ($width < 100 || $height < 100 || $width > $maxW || $height > $maxH) {
            throw ValidationException::withMessages([
                'photo' => ["Độ phân giải ảnh ({$width}x{$height}) vượt giới hạn hệ thống."],
            ]);
        }

        $prefix = config('photobooth.disks.new_results_on_desktop_r2')
            ? self::WEBSITE_R2_PREFIX
            : trim((string) config('photobooth.paths.results', 'photobooth/results'), '/');
        $filename = Str::uuid()->toString().'.webp';

        $source = file_get_contents($realPath);
        abort_if($source === false, 422, 'Không thể đọc nội dung ảnh.');
        $webp = $this->codec->losslessWebP($source);
        $thumbnail = $this->codec->thumbnail($source);
        $objectKey = $prefix.'/'.$filename;
        $options = ['visibility' => 'private', 'ContentType' => 'image/webp'];
        $disk = Storage::disk($this->diskForResult($objectKey));
        try {
            abort_unless($disk->put($objectKey, $webp, $options)
                && $disk->put($this->resultThumbnailKey($objectKey), $thumbnail, $options),
                503, 'Không thể lưu ảnh vào kho lưu trữ riêng tư.');
        } catch (Throwable $error) {
            $this->deletePrivate($objectKey);
            throw $error;
        }

        return [
            'object_key' => $objectKey,
            'mime_type' => 'image/webp',
            'file_size' => strlen($webp),
            'width' => $width,
            'height' => $height,
        ];
    }

    public function resultThumbnailKey(string $objectKey): ?string
    {
        return str_ends_with($objectKey, '.webp') ? dirname($objectKey).'/thumbnails/'.basename($objectKey) : null;
    }

    public function exportPrivatePhoto(string $objectKey, string $format): string
    {
        $source = Storage::disk($this->diskForResult($objectKey))->get($objectKey);
        abort_if($source === null, 404, 'Không tìm thấy ảnh.');

        return $this->codec->export($source, $format);
    }

    public function publicUrl(?string $objectKey): ?string
    {
        if (! $objectKey) {
            return null;
        }

        $configuredBase = rtrim((string) config('photobooth.public_url', ''), '/');
        if ($configuredBase !== '') {
            return $configuredBase.'/'.ltrim($objectKey, '/');
        }

        return Storage::disk($this->publicDiskName())->url($objectKey);
    }

    public function temporaryPrivateUrl(string $objectKey, int $ttlMinutes = 15, ?string $downloadName = null): string
    {
        $disk = Storage::disk($this->diskForResult($objectKey));
        $expiresAt = Carbon::now()->addMinutes(max(1, min(60, $ttlMinutes)));
        $options = [];
        if ($downloadName) {
            $options['ResponseContentDisposition'] = 'attachment; filename="'.$downloadName.'"';
        }

        try {
            return $disk->temporaryUrl($objectKey, $expiresAt, $options);
        } catch (Throwable) {
            // Fallback for local/fake disks during testing that do not sign S3 URLs
            return $disk->url($objectKey);
        }
    }

    public function deletePublic(?string $objectKey): void
    {
        if (! $objectKey) {
            return;
        }
        try {
            Storage::disk($this->publicDiskName())->delete($objectKey);
        } catch (Throwable) {
            // Swallow cleanup failure to avoid masking original operation
        }
    }

    public function deletePrivate(?string $objectKey): void
    {
        if (! $objectKey) {
            return;
        }
        try {
            Storage::disk($this->diskForResult($objectKey))->delete(array_filter([$objectKey, $this->resultThumbnailKey($objectKey)]));
        } catch (Throwable) {
            // Swallow cleanup failure
        }
    }

    /**
     * Sample alpha channel using GD to check whether a PNG frame actually has transparent cutouts.
     */
    private function detectPngTransparency(string $path, int $width, int $height): bool
    {
        if (! function_exists('imagecreatefrompng')) {
            return true;
        }

        $img = @imagecreatefrompng($path);
        if (! $img) {
            return true;
        }

        try {
            $stepX = max(1, (int) floor($width / 64));
            $stepY = max(1, (int) floor($height / 64));

            for ($y = 0; $y < $height; $y += $stepY) {
                for ($x = 0; $x < $width; $x += $stepX) {
                    $rgba = imagecolorat($img, $x, $y);
                    $alpha = ($rgba >> 24) & 0x7F;
                    if ($alpha > 0) {
                        return true;
                    }
                }
            }

            return false;
        } finally {
            imagedestroy($img);
        }
    }
}
