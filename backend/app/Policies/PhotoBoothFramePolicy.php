<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\PhotoBoothFrame;
use App\Models\User;

class PhotoBoothFramePolicy
{
    public function viewAny(User $user): bool
    {
        return $this->isAdminOrStaff($user);
    }

    public function view(User $user, PhotoBoothFrame $frame): bool
    {
        return $this->isAdminOrStaff($user);
    }

    public function create(User $user): bool
    {
        return $this->isAdminOrStaff($user);
    }

    public function update(User $user, PhotoBoothFrame $frame): bool
    {
        return $this->isAdminOrStaff($user);
    }

    public function delete(User $user, PhotoBoothFrame $frame): bool
    {
        return $this->isAdmin($user);
    }

    public function manageSettings(User $user): bool
    {
        return $this->isAdmin($user);
    }

    public function viewStatistics(User $user): bool
    {
        return $this->isAdminOrStaff($user);
    }

    private function isAdmin(User $user): bool
    {
        return $user->role === UserRole::Admin;
    }

    private function isAdminOrStaff(User $user): bool
    {
        return $user->can('photobooth.manage');
    }
}
