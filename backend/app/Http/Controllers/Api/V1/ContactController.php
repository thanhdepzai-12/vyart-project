<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Contact\SendContactRequest;
use App\Services\Contact\ContactEmailService;
use Illuminate\Http\JsonResponse;
use RuntimeException;

class ContactController extends Controller
{
    public function __construct(
        private readonly ContactEmailService $contactEmails,
    ) {}

    public function send(SendContactRequest $request): JsonResponse
    {
        try {
            $id = $this->contactEmails->send($request->validated());
        } catch (RuntimeException $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 503);
        }

        return response()->json([
            'success' => true,
            'message' => 'Đã gửi tin nhắn cho VYART.',
            'data' => [
                'id' => $id,
            ],
        ]);
    }
}
