<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Repositories\Auth\UserRepository;
use Illuminate\Contracts\Session\Session;

class ProfileService
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly GooglePasswordSetup $passwordSetup,
    ) {}

    public function show(User $user, ?Session $session = null): User
    {
        $account = $this->users->find($user->id);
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
