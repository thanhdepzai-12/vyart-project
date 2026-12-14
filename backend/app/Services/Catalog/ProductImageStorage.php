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
        $stored = [];

        try {
            $cardKey = $this->assets->storePublicWebp($prefix.'-card.webp', $variants['card']);
            $stored[] = $cardKey;
            $detailKey = $this->assets->storePublicWebp($prefix.'-detail.webp', $variants['detail']);
        } catch (Throwable $error) {
            $this->remove($stored);
            throw $error;
        }

        return ['card_object_key' => $cardKey, 'object_key' => $detailKey];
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
