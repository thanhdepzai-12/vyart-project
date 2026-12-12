<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\UpdatePasswordRequest;
use App\Http\Requests\Auth\VerifyPasswordResetCodeRequest;
use App\Http\Resources\Auth\UserResource;
use App\Services\Auth\AuthenticationService;
use App\Services\Auth\PasswordRecoveryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class AuthController
{
    public function __construct(
        private readonly AuthenticationService $authentication,
        private readonly PasswordRecoveryService $recovery,
    ) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $user = $this->authentication->register($request->validated(), $request->session());

        return UserResource::make($user)->additional(['success' => true, 'message' => 'Đã tạo tài khoản.'])
            ->response()->setStatusCode(201);
    }

    public function login(LoginRequest $request): UserResource
    {
        $user = $this->authentication->login($request->validated(), $request->session());

        return UserResource::make($user)->additional(['success' => true, 'message' => 'Đăng nhập thành công.']);
    }

    public function logout(Request $request): Response
    {
        $this->authentication->logout($request->session());

        return response()->noContent();
    }

    public function forgotPassword(ForgotPasswordRequest $request): Response
    {
        $this->recovery->requestCode($request->validated('email'));

        return response()->noContent();
    }

    public function verifyPasswordResetCode(VerifyPasswordResetCodeRequest $request): JsonResponse
    {
        $token = $this->recovery->verifyCode($request->validated('email'), $request->validated('code'));

        return response()->json(['success' => true, 'data' => ['token' => $token]])
            ->header('Cache-Control', 'no-store');
    }

    public function resetPassword(ResetPasswordRequest $request): Response
    {
        $this->recovery->resetPassword($request->validated());

        return response()->noContent();
    }

    public function updatePassword(UpdatePasswordRequest $request): Response
    {
        $this->authentication->updatePassword($request->user(), $request->validated(), $request->session());

        return response()->noContent();
    }
}
