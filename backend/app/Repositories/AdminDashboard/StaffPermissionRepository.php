<?php

namespace App\Repositories\AdminDashboard;

use App\Enums\UserRole;
use App\Models\Permission;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class StaffPermissionRepository
{
    public function listAllPermissions(): Collection
    {
        return Permission::query()
            ->orderBy('group')
            ->orderBy('id')
            ->get();
    }

    public function listStaffAndAdmins(): Collection
    {
        return User::query()
            ->whereIn('role', [UserRole::Admin->value, UserRole::Staff->value])
            ->orderByRaw("CASE WHEN role = 'admin' THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get();
    }

    public function findUserById(int $id, bool $lock = false): ?User
    {
        return User::query()->when($lock, fn ($query) => $query->lockForUpdate())->find($id);
    }

    /**
     * @return array<int, array<int, string>> Map of user_id => list of permission slugs
     */
    public function permissionSlugsByUserIds(array $userIds): array
    {
        if ($userIds === []) {
            return [];
        }

        $rows = DB::table('staff_permissions')
            ->join('permissions', 'permissions.id', '=', 'staff_permissions.permission_id')
            ->whereIn('staff_permissions.user_id', $userIds)
            ->get(['staff_permissions.user_id', 'permissions.slug']);

        $map = [];
        foreach ($rows as $row) {
            $map[(int) $row->user_id][] = (string) $row->slug;
        }

        return $map;
    }

    /**
     * @return array<int, string>
     */
    public function permissionSlugsForUser(int $userId): array
    {
        return DB::table('staff_permissions')
            ->join('permissions', 'permissions.id', '=', 'staff_permissions.permission_id')
            ->where('staff_permissions.user_id', $userId)
            ->pluck('permissions.slug')
            ->map(fn ($slug) => (string) $slug)
            ->all();
    }

    public function createStaffUser(array $attributes): User
    {
        $user = new User;
        $user->name = $attributes['name'];
        $user->email = $attributes['email'];
        $user->password = $attributes['password'];
        $user->role = UserRole::Staff;
        $user->save();

        return $user->refresh();
    }

    public function syncUserPermissions(User $staff, array $permissionSlugs, int $grantedBy): array
    {
        $permissionIds = Permission::query()
            ->whereIn('slug', $permissionSlugs)
            ->pluck('id', 'slug')
            ->all();

        DB::table('staff_permissions')
            ->where('user_id', $staff->id)
            ->delete();

        $now = now();
        $rows = [];
        foreach ($permissionIds as $slug => $permissionId) {
            $rows[] = [
                'user_id' => $staff->id,
                'permission_id' => $permissionId,
                'granted_by' => $grantedBy,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            DB::table('staff_permissions')->insert($rows);
        }

        return array_keys($permissionIds);
    }

    public function updateRole(User $user, UserRole $role): User
    {
        $user->role = $role;
        $user->save();

        return $user->refresh();
    }
}
