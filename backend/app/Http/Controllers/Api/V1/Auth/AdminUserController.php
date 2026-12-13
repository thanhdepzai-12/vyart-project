<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Auth\IndexUsersRequest;
use App\Http\Resources\Auth\UserResource;
use App\Services\Auth\AdminUserService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AdminUserController
{
    public function __construct(private readonly AdminUserService $users) {}

    public function index(IndexUsersRequest $request): AnonymousResourceCollection
    {
        return UserResource::collection($this->users->index($request->validated()))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function grantAdmin(Request $request, int $userId): UserResource
    {
        $user = $this->users->grantAdmin($request->user(), $userId);

        return UserResource::make($user)->additional(['success' => true, 'message' => 'Đã cấp quyền quản trị viên.']);
    }
}
