<?php

namespace App\Http\Controllers\Api\V1\AdminDashboard;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdminDashboard\ReportFilterRequest;
use App\Services\AdminDashboard\AdminReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class AdminReportController extends Controller
{
    public function __construct(
        private readonly AdminReportService $reports,
    ) {}

    public function show(ReportFilterRequest $request, string $type): JsonResponse
    {
        $dataset = $this->reports->preview($request->user(), $type, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Success',
            'data' => $dataset,
        ]);
    }

    public function export(ReportFilterRequest $request, string $type): Response
    {
        $result = $this->reports->exportExcel($request->user(), $type, $request->validated());

        return response($result['binary'], 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="'.$result['filename'].'"',
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
        ]);
    }
}
