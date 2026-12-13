<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Controllers\Controller;
use App\Http\Requests\PhotoBooth\UpdatePhotoBoothSettingsRequest;
use App\Models\PhotoBoothFrame;
use App\Services\PhotoBooth\PhotoBoothSettingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class AdminSettingsController extends Controller
{
    public function __construct(
        private readonly PhotoBoothSettingService $settings,
    ) {}

    public function show(Request $request): JsonResponse
    {
        Gate::forUser($request->user())->authorize('viewAny', PhotoBoothFrame::class);

        return response()->json([
            'success' => true,
            'message' => 'Success',
            'data' => $this->settings->getLimits(),
        ]);
    }

    public function update(UpdatePhotoBoothSettingsRequest $request): JsonResponse
    {
        $updated = $this->settings->update($request->user(), $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Settings updated',
            'data' => $updated,
        ]);
    }
}
