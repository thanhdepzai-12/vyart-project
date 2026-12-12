<?php

namespace App\Services\AdminDashboard;

use App\Enums\UserRole;
use App\Models\User;
use App\Repositories\AdminDashboard\StaffPermissionRepository;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class AdminPermissionService
{
    public function __construct(
        private readonly StaffPermissionRepository $repository,
        private readonly AuditLogService $audit,
    ) {}

    public function hasPermission(User $user, string $permissionSlug): bool
    {
        if ($user->role === UserRole::Admin) {
            return true;
        }

        if ($user->role !== UserRole::Staff) {
            return false;
        }

        return in_array($permissionSlug, $this->repository->permissionSlugsForUser($user->id), true);
    }

    public function authorize(User $user, string $permissionSlug): void
    {
        if (! $this->hasPermission($user, $permissionSlug)) {
            throw new AccessDeniedHttpException('Bạn không có quyền thực hiện thao tác quản trị này.');
        }
    }

    public function authorizeAdminOnly(User $user): void
    {
        if ($user->role !== UserRole::Admin) {
            throw new AccessDeniedHttpException('Chỉ Quản trị viên (Admin) mới được phép thực hiện thao tác này.');
        }
    }

    public function listPermissions(User $actor): Collection
    {
        $this->authorizeAdminOnly($actor);

        return $this->repository->listAllPermissions();
    }

    /**
     * @return array<int, array{user: User, permissions: array<int, string>}>
     */
    public function listStaff(User $actor): array
    {
        $this->authorizeAdminOnly($actor);

        $users = $this->repository->listStaffAndAdmins();
        $permMap = $this->repository->permissionSlugsByUserIds($users->pluck('id')->all());
        $allSlugs = $this->repository->listAllPermissions()->pluck('slug')->all();

        return $users->map(fn (User $user) => [
            'user' => $user,
            'permissions' => $user->role === UserRole::Admin
                ? $allSlugs
                : ($permMap[$user->id] ?? []),
        ])->all();
    }

    /**
     * Create a new Staff account with explicit granular permissions (never allows Staff to escalate to Admin).
     *
     * @return array{user: User, permissions: array<int, string>}
     */
    public function createStaff(User $actor, array $validated): array
    {
        $this->authorizeAdminOnly($actor);

        return DB::transaction(function () use ($actor, $validated): array {
            $staff = $this->repository->createStaffUser([
                'name' => trim($validated['name']),
                'email' => strtolower(trim($validated['email'])),
                'password' => $validated['password'],
            ]);

            $granted = $this->repository->syncUserPermissions(
                $staff,
                $validated['permissions'] ?? ['dashboard.view'],
                $actor->id,
            );

            $this->audit->record(
                actor: $actor,
                module: 'staff',
                action: 'staff.created',
                targetType: User::class,
                targetId: $staff->id,
                description: "Tạo tài khoản nhân viên {$staff->email}",
                metadata: ['permissions' => $granted],
            );

            return [
                'user' => $staff,
                'permissions' => $granted,
            ];
        });
    }

    /**
     * Update a Staff user's granular permissions or safely toggle Staff/Customer role.
     * Prevents Admin self-demotion and blocks privilege escalation by non-Admins.
     *
     * @return array{user: User, permissions: array<int, string>}
     */
    public function updateStaffPermissions(User $actor, int $targetUserId, array $validated): array
    {
        $this->authorizeAdminOnly($actor);

        return DB::transaction(function () use ($actor, $targetUserId, $validated): array {
            $target = $this->repository->findUserById($targetUserId, lock: true);
            if (! $target) {
                throw new NotFoundHttpException('Không tìm thấy tài khoản nhân viên.');
            }

            if ($target->role === UserRole::Admin) {
                if (isset($validated['role'])) {
                    throw ValidationException::withMessages(['role' => 'Không thể hạ quyền quản trị viên tại mục Nhân viên.']);
                }
                if (isset($validated['permissions'])) {
                    throw ValidationException::withMessages(['permissions' => 'Tài khoản Admin mặc định có toàn quyền hệ thống.']);
                }
            }

            if (isset($validated['role'])) {
                $newRole = UserRole::from($validated['role']);
                $target = $this->repository->updateRole($target, $newRole);
            }

            $granted = $target->role === UserRole::Staff
                ? $this->repository->syncUserPermissions($target, $validated['permissions'] ?? [], $actor->id)
                : ($target->role === UserRole::Admin
                    ? $this->repository->listAllPermissions()->pluck('slug')->all()
                    : $this->repository->syncUserPermissions($target, [], $actor->id));

            $this->audit->record(
                actor: $actor,
                module: 'staff',
                action: 'staff.permissions_updated',
                targetType: User::class,
                targetId: $target->id,
                description: "Cập nhật phân quyền cho {$target->email}",
                metadata: ['role' => $target->role->value, 'permissions' => $granted],
            );

            return [
                'user' => $target,
                'permissions' => $granted,
            ];
        });
    }
}
