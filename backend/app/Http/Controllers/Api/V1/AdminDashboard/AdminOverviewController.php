<?php

namespace App\Http\Controllers\Api\V1\AdminDashboard;

use App\Http\Controllers\Controller;
use App\Services\AdminDashboard\AdminAnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminOverviewController extends Controller
{
    public function __construct(
        private readonly AdminAnalyticsService $analytics,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        $data = $this->analytics->overview(
            $request->user(),
            (string) $request->query('period', 'month'),
        );

        return response()->json([
            'success' => true,
            'message' => 'Success',
            'data' => $data,
        ]);
    }
}
