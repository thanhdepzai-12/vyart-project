<?php

namespace App\Repositories\AdminDashboard;

use App\Models\Setting;
use Illuminate\Database\Eloquent\Collection;

class SystemSettingRepository
{
    public function listAll(): Collection
    {
        return Setting::query()
            ->orderBy('group')
            ->orderBy('key')
            ->get();
    }

    public function findByKey(string $key): ?Setting
    {
        return Setting::query()->where('key', $key)->first();
    }

    public function upsert(string $group, string $key, mixed $value, bool $isPublic, ?int $updatedBy): Setting
    {
        return Setting::query()->updateOrCreate(
            ['key' => $key],
            [
                'group' => $group,
                'value' => $value,
                'is_public' => $isPublic,
                'updated_by' => $updatedBy,
            ],
        );
    }
}
