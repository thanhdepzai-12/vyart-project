<?php

namespace App\Services\Auth;

use App\Enums\UserRole;
use App\Models\User;
use App\Repositories\Auth\UserRepository;
use App\Services\AdminDashboard\AuditLogService;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class AdminUserService
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly AuditLogService $audit,
    ) {}

    public function index(array $filters): LengthAwarePaginator
    {
        Gate::authorize('customers.view');

        return $this->users->paginate($filters);
    }

    public function grantAdmin(User $actor, int $userId): User
    {
        Gate::forUser($actor)->authorize('admin.grant');

        return DB::transaction(function () use ($actor, $userId): User {
            $target = $this->users->find($userId, lock: true);
            abort_unless($target->canSignIn(), 422, 'Tài khoản đã bị vô hiệu hóa.');
            if ($target->role === UserRole::Admin) {
                return $target;
            }

            $this->users->update($target, ['role' => UserRole::Admin]);
            $this->users->revokeSessions($target);
            $this->audit->record(
                actor: $actor,
                module: 'users',
                action: 'users.admin_granted',
                targetType: User::class,
                targetId: $target->id,
                description: "Cấp quyền quản trị viên cho {$target->email}",
            );

            return $target;
        }, 3);
    }
}
