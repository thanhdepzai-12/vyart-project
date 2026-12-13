<?php

namespace App\Policies;

use App\Models\PhotoBoothFrame;
use App\Models\User;

class PhotoBoothFramePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function view(User $user, PhotoBoothFrame $frame): bool
    {
        return $user->isAdmin();
    }

    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user, PhotoBoothFrame $frame): bool
    {
        return $user->isAdmin();
    }

    public function delete(User $user, PhotoBoothFrame $frame): bool
    {
        return $user->isAdmin();
    }

    public function manageSettings(User $user): bool
    {
        return $user->isAdmin();
    }

    public function viewStatistics(User $user): bool
    {
        return $user->isAdmin();
    }
}
