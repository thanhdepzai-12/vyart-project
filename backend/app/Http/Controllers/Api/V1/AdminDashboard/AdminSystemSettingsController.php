<?php

namespace App\Http\Controllers\Api\V1\AdminDashboard;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdminDashboard\UpdateSystemSettingsRequest;
use App\Http\Resources\AdminDashboard\SettingResource;
use App\Services\AdminDashboard\SystemSettingService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AdminSystemSettingsController extends Controller
{
    public function __construct(
        private readonly SystemSettingService $settings,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return SettingResource::collection($this->settings->listAll($request->user()))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function update(UpdateSystemSettingsRequest $request): AnonymousResourceCollection
    {
        $updated = $this->settings->updateBatch($request->user(), $request->validated('settings'));

        return SettingResource::collection($updated)
            ->additional(['success' => true, 'message' => 'Settings updated']);
    }
}
