<?php

namespace App\Http\Controllers\Api\V1\PhotoBooth;

use App\Http\Controllers\Controller;
use App\Services\PhotoBooth\PhotoBoothStatisticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminStatisticsController extends Controller
{
    public function __construct(
        private readonly PhotoBoothStatisticsService $statistics,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $data = $this->statistics->getOverview(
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
