<?php

namespace App\Services\AdminDashboard;

use App\Models\User;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class AdminPermissionService
{
    public function authorizeAdminOnly(User $user): void
    {
        if (! $user->isAdmin()) {
            throw new AccessDeniedHttpException('Chỉ Quản trị viên (Admin) mới được phép thực hiện thao tác này.');
        }
    }
}
