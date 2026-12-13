<?php

namespace App\Services\PhotoBooth;

use Illuminate\Validation\ValidationException;

final class PhotoImageCodec
{
    public function losslessWebP(string $source): string
    {
        abort_unless(defined('IMG_WEBP_LOSSLESS') && function_exists('imagewebp'), 503, 'Máy chủ chưa hỗ trợ lưu WebP lossless.');

        return $this->encode($source, 'webp');
    }

    public function export(string $source, string $format): string
    {
        abort_unless(in_array($format, ['png', 'jpeg'], true), 422, 'Chỉ hỗ trợ tải ảnh PNG hoặc JPEG.');

        return $this->encode($source, $format);
    }

    public function thumbnail(string $source): string
    {
        return $this->encode($source, 'webp', thumbnail: true);
    }

    private function encode(string $source, string $format, bool $thumbnail = false): string
    {
        $info = @getimagesizefromstring($source);
        if (! $info || ! in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP], true)
            || $info[0] > 8000 || $info[1] > 8000 || $info[0] * $info[1] > 24_000_000) {
            throw ValidationException::withMessages(['photo' => 'Tệp ảnh không hợp lệ hoặc vượt kích thước hỗ trợ.']);
        }

        $image = @imagecreatefromstring($source);
        if ($image === false) {
            throw ValidationException::withMessages(['photo' => 'Không thể đọc nội dung ảnh.']);
        }

        imagepalettetotruecolor($image);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        $width = $info[0];
        $height = $info[1];
        if ($thumbnail) {
            $scale = min(1, 300 / $width, 450 / $height);
            $width = max(1, (int) round($width * $scale));
            $height = max(1, (int) round($height * $scale));
            $image = imagescale($image, $width, $height, IMG_BILINEAR_FIXED);
            abort_unless($image, 503, 'Không thể tạo ảnh thu nhỏ.');
            imagesavealpha($image, true);
        }
        if ($format === 'jpeg') {
            $background = imagecreatetruecolor($info[0], $info[1]);
            imagefill($background, 0, 0, imagecolorallocate($background, 255, 255, 255));
            imagecopy($background, $image, 0, 0, 0, 0, $info[0], $info[1]);
            $image = $background;
        }

        ob_start();
        try {
            $encoded = match ($format) {
                'webp' => imagewebp($image, null, $thumbnail ? 76 : IMG_WEBP_LOSSLESS),
                'jpeg' => imagejpeg($image, null, 95),
                'png' => imagepng($image),
            };
            $bytes = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        $result = $bytes ? @getimagesizefromstring($bytes) : false;
        abort_unless($encoded && $result && $result['mime'] === 'image/'.$format
            && $result[0] === $width && $result[1] === $height
            && ($format !== 'webp' || $thumbnail || substr($bytes, 12, 4) === 'VP8L'),
            503, 'Không thể chuyển đổi ảnh. Vui lòng thử lại.');

        return $bytes;
    }
}
