<?php

namespace App\Services\AdminDashboard;

use App\Models\Setting;
use App\Models\User;
use App\Repositories\AdminDashboard\SystemSettingRepository;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class SystemSettingService
{
    public function __construct(
        private readonly SystemSettingRepository $settings,
        private readonly AdminPermissionService $permissions,
        private readonly AuditLogService $audit,
    ) {}

    public function listAll(User $actor): Collection
    {
        $this->permissions->authorizeAdminOnly($actor);

        return $this->settings->listAll();
    }

    public function updateBatch(User $actor, array $items): Collection
    {
        $this->permissions->authorizeAdminOnly($actor);

        return DB::transaction(function () use ($actor, $items): Collection {
            $updatedKeys = [];
            foreach ($items as $item) {
                $group = (string) ($item['group'] ?? explode('.', (string) $item['key'])[0] ?? 'general');
                $key = (string) $item['key'];
                $value = $item['value'] ?? null;
                $isPublic = (bool) ($item['is_public'] ?? false);

                $this->settings->upsert($group, $key, $value, $isPublic, $actor->id);
                $updatedKeys[] = $key;
            }

            $this->audit->record(
                actor: $actor,
                module: 'settings',
                action: 'settings.updated',
                targetType: Setting::class,
                targetId: null,
                description: 'Cập nhật cấu hình hệ thống MYFCam',
                metadata: ['keys' => $updatedKeys],
            );

            return $this->settings->listAll();
        });
    }
}
