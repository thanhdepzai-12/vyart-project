<?php

namespace App\Services\Catalog;

use GdImage;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class ProductImageOptimizer
{
    public function encode(string $path): array
    {
        if (! function_exists('imagewebp')) {
            throw new RuntimeException('Máy chủ cần PHP GD hỗ trợ WebP để lưu ảnh sản phẩm.');
        }

        $info = @getimagesize($path);
        if (! $info || $info[0] > 6000 || $info[1] > 6000 || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw ValidationException::withMessages(['image' => 'Ảnh phải là JPG, PNG hoặc WebP và không lớn hơn 6.000 × 6.000 px.']);
        }

        $image = match ($info[2]) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($path),
            IMAGETYPE_PNG => @imagecreatefrompng($path),
            IMAGETYPE_WEBP => @imagecreatefromwebp($path),
        };
        if (! $image) {
            throw ValidationException::withMessages(['image' => 'Không đọc được ảnh. Hãy thử xuất lại tệp.']);
        }

        if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
            $orientation = (int) (@exif_read_data($path)['Orientation'] ?? 1);
            if (in_array($orientation, [2, 4, 5, 7], true)) {
                imageflip($image, in_array($orientation, [2, 5, 7], true) ? IMG_FLIP_HORIZONTAL : IMG_FLIP_VERTICAL);
            }
            $rotation = match ($orientation) {
                3 => 180,
                5, 8 => 90,
                6, 7 => -90,
                default => 0,
            };
            if ($rotation !== 0) {
                $image = imagerotate($image, $rotation, 0) ?: $image;
            }
        }

        return [
            'card' => $this->variant($image, 420, 76),
            'detail' => $this->variant($image, 1440, 84),
        ];
    }

    private function variant(GdImage $image, int $maxEdge, int $quality): string
    {
        $sourceWidth = imagesx($image);
        $sourceHeight = imagesy($image);
        $scale = min(1, $maxEdge / max($sourceWidth, $sourceHeight));
        $width = max(1, (int) round($sourceWidth * $scale));
        $height = max(1, (int) round($sourceHeight * $scale));
        $canvas = imagecreatetruecolor($width, $height);
        if (! $canvas) {
            throw new RuntimeException('Không thể chuẩn bị ảnh WebP.');
        }

        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        imagefill($canvas, 0, 0, imagecolorallocatealpha($canvas, 0, 0, 0, 127));
        if (! imagecopyresampled($canvas, $image, 0, 0, 0, 0, $width, $height, $sourceWidth, $sourceHeight)) {
            throw new RuntimeException('Không thể đổi kích thước ảnh.');
        }

        $stream = fopen('php://temp', 'w+b');
        try {
            $saved = imagewebp($canvas, $stream, $quality);
            rewind($stream);
            $bytes = stream_get_contents($stream);
        } finally {
            fclose($stream);
        }

        if (! $saved || ! $bytes || substr($bytes, 8, 4) !== 'WEBP') {
            throw new RuntimeException('Không thể xuất ảnh WebP.');
        }

        return $bytes;
    }
}
