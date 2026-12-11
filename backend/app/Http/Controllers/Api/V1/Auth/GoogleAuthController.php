<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Services\Auth\GoogleAuthenticationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class GoogleAuthController
{
    public function __construct(private readonly GoogleAuthenticationService $google) {}

    public function redirect(): RedirectResponse
    {
        return $this->google->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        return $this->google->callback($request->session());
    }
}
