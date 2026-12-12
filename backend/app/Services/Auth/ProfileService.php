<?php

namespace App\Services\Auth;

use App\Enums\UserRole;
use App\Models\User;
use App\Repositories\AdminDashboard\StaffPermissionRepository;
use App\Repositories\Auth\UserRepository;
use Illuminate\Contracts\Session\Session;

class ProfileService
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly StaffPermissionRepository $permissions,
        private readonly GooglePasswordSetup $passwordSetup,
    ) {}

    public function show(User $user, ?Session $session = null): User
    {
        $account = $this->users->find($user->id);
        $account->permissionSlugs = $account->role === UserRole::Staff
            ? $this->permissions->permissionSlugsForUser($account->id) : [];
        if ($session !== null) {
            $account->googlePasswordSetupAvailable = $this->passwordSetup->available($account, $session);
        }

        return $account;
    }

    public function update(User $user, array $data, ?Session $session = null): User
    {
        $this->users->update($user, $data);

        return $this->show($user, $session);
    }
}
