<?php

namespace App\Repositories\PhotoBooth;

use App\Models\PhotoBoothSetting;

class PhotoBoothSettingRepository
{
    public function allKeyValues(): array
    {
        return PhotoBoothSetting::query()
            ->pluck('value', 'key')
            ->all();
    }

    public function upsertMany(array $pairs): void
    {
        foreach ($pairs as $key => $value) {
            PhotoBoothSetting::query()->updateOrCreate(
                ['key' => $key],
                ['value' => $value],
            );
        }
    }
}
