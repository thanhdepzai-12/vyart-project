<?php

namespace App\Repositories\Auth;

use App\Models\ShippingAddress;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

class ShippingAddressRepository
{
    public function all(int $userId): Collection
    {
        return $this->ownedBy($userId)->orderByDesc('is_default')->orderBy('id')->get();
    }

    public function find(int $userId, int $id): ShippingAddress
    {
        return $this->ownedBy($userId)->findOrFail($id);
    }

    public function add(int $userId, array $data): ShippingAddress
    {
        return ShippingAddress::query()->create([
            'user_id' => $userId,
            'is_default' => ! $this->ownedBy($userId)->where('is_default', true)->exists(),
        ] + $data);
    }

    public function setDefault(int $userId, int $id): ShippingAddress
    {
        $address = $this->find($userId, $id);
        $this->ownedBy($userId)->whereKeyNot($id)->where('is_default', true)->update(['is_default' => false]);
        $address->update(['is_default' => true]);

        return $address;
    }

    private function ownedBy(int $userId): Builder
    {
        return ShippingAddress::query()->where('user_id', $userId);
    }
}
