<?php

namespace App\Services\Catalog;

use App\Services\Storage\AssetStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Throwable;

class ProductImageStorage
{
    public function __construct(
        private readonly ProductImageOptimizer $optimizer,
        private readonly AssetStorage $assets,
    ) {}

    public function store(UploadedFile $file): array
    {
        $variants = $this->optimizer->encode($file->getPathname());
        $prefix = 'products/webp/'.Str::uuid();
        $keys = ['card_object_key' => $prefix.'-card.webp', 'object_key' => $prefix.'-detail.webp'];
        $stored = [];

        try {
            $this->assets->storePublicWebp($keys['card_object_key'], $variants['card']);
            $stored[] = $keys['card_object_key'];
            $this->assets->storePublicWebp($keys['object_key'], $variants['detail']);
        } catch (Throwable $error) {
            $this->remove($stored);
            throw $error;
        }

        return $keys;
    }

    public function remove(array $keys): void
    {
        foreach ($keys as $key) {
            try {
                $this->assets->remove($key);
            } catch (Throwable $error) {
                report($error);
            }
        }
    }
}
