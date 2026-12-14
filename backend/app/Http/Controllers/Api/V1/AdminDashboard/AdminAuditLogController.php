<?php

namespace App\Http\Controllers\Api\V1\AdminDashboard;

use App\Http\Controllers\Controller;
use App\Http\Resources\AdminDashboard\AuditLogResource;
use App\Services\AdminDashboard\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AdminAuditLogController extends Controller
{
    public function __construct(
        private readonly AuditLogService $audit,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $paginated = $this->audit->list(
            $request->user(),
            $request->only(['module', 'action', 'actor', 'from', 'to', 'pagination', 'cursor']),
            (int) $request->integer('per_page', 25),
        );

        return AuditLogResource::collection($paginated)
            ->additional(['success' => true, 'message' => 'Success']);
    }
}
