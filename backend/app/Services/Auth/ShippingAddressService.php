<?php

namespace App\Services\Auth;

use App\Models\ShippingAddress;
use App\Repositories\Auth\ShippingAddressRepository;
use App\Repositories\Auth\UserRepository;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class ShippingAddressService
{
    public function __construct(
        private readonly ShippingAddressRepository $addresses,
        private readonly UserRepository $users,
    ) {}

    public function list(int $userId): Collection
    {
        return $this->addresses->all($userId);
    }

    public function create(int $userId, array $data): ShippingAddress
    {
        return DB::transaction(function () use ($userId, $data): ShippingAddress {
            $this->users->find($userId, lock: true);

            return $this->addresses->add($userId, $data);
        }, 3);
    }

    public function setDefault(int $userId, int $id): ShippingAddress
    {
        return DB::transaction(function () use ($userId, $id): ShippingAddress {
            $this->users->find($userId, lock: true);

            return $this->addresses->setDefault($userId, $id);
        }, 3);
    }

    public function checkoutDetails(int $userId, int $id): array
    {
        $address = $this->addresses->find($userId, $id);

        return ['fullName' => $address->full_name, 'phone' => $address->phone, 'address' => $address->formatted()];
    }
}
