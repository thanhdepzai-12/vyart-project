<?php

namespace App\Repositories\Auth;

use App\Models\SocialAccount;
use App\Models\User;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

class UserRepository
{
    public function byEmail(string $email, bool $lock = false): ?User
    {
        return User::query()->where('email', $email)->when($lock, fn ($query) => $query->lockForUpdate())->first();
    }

    public function find(int $id, bool $lock = false): User
    {
        return User::query()->when($lock, fn ($query) => $query->lockForUpdate())->findOrFail($id);
    }

    public function paginate(array $filters): LengthAwarePaginator
    {
        $term = trim($filters['q'] ?? '');

        return User::query()
            ->when($filters['role'] ?? null, fn ($query, $role) => $query->where('role', $role))
            ->when($term !== '', function ($query) use ($term): void {
                $query->where(function ($matches) use ($term): void {
                    $matches->whereLike('email', "%{$term}%")->orWhereLike('name', "%{$term}%");
                    if (ctype_digit($term) && strlen($term) < 19) {
                        $matches->orWhere('id', (int) $term);
                    }
                });
            })
            ->latest('id')->paginate(30);
    }

    public function create(array $attributes): User
    {
        return User::query()->create($attributes);
    }

    public function update(User $user, array $attributes): User
    {
        $user->forceFill($attributes)->save();

        return $user;
    }

    public function socialUser(string $provider, string $subject): ?User
    {
        return SocialAccount::query()->where('provider', $provider)
            ->where('provider_subject', $subject)->with('user')->first()?->user;
    }

    public function linkSocial(User $user, string $provider, string $subject): SocialAccount
    {
        return SocialAccount::query()->create([
            'user_id' => $user->id, 'provider' => $provider, 'provider_subject' => $subject,
        ]);
    }

    public function revokeSessions(User $user, ?string $keepId = null): void
    {
        $user->tokens()->delete();
        if (config('session.driver') === 'database') {
            $sessions = DB::connection(config('session.connection'))->table(config('session.table'))
                ->where('user_id', $user->id);
            if ($keepId !== null) {
                $sessions->where('id', '!=', $keepId);
            }
            $sessions->delete();
        }
    }
}
