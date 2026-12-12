<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Auth\IndexUsersRequest;
use App\Http\Resources\Auth\UserResource;
use App\Services\Auth\StaffService;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Request;

class StaffController
{
    public function __construct(private readonly StaffService $staff) {}

    public function index(IndexUsersRequest $request): AnonymousResourceCollection
    {
        return UserResource::collection($this->staff->index($request->validated()))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function grantAdmin(Request $request, int $userId): UserResource
    {
        $user = $this->staff->grantAdmin($request->user(), $userId);

        return UserResource::make($user)->additional(['success' => true, 'message' => 'Đã cấp quyền quản trị viên.']);
    }
}
