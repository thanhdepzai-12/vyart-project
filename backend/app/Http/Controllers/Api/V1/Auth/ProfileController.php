<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\Auth\UserResource;
use App\Services\Auth\ProfileService;
use Illuminate\Http\Request;

class ProfileController
{
    public function __construct(private readonly ProfileService $profile) {}

    public function show(Request $request): UserResource
    {
        $user = $this->profile->show($request->user(), $request->session());

        return UserResource::make($user)->additional(['success' => true, 'message' => 'Success']);
    }

    public function update(UpdateProfileRequest $request): UserResource
    {
        $user = $this->profile->update($request->user(), $request->validated(), $request->session());

        return UserResource::make($user)->additional(['success' => true, 'message' => 'Đã lưu hồ sơ.']);
    }
}
