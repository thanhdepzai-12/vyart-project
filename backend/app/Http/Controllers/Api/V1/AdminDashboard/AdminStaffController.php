<?php

namespace App\Http\Controllers\Api\V1\AdminDashboard;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdminDashboard\StoreStaffRequest;
use App\Http\Requests\AdminDashboard\UpdateStaffPermissionsRequest;
use App\Http\Resources\AdminDashboard\PermissionResource;
use App\Services\AdminDashboard\AdminPermissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AdminStaffController extends Controller
{
    public function __construct(
        private readonly AdminPermissionService $permissions,
    ) {}

    public function permissions(Request $request): AnonymousResourceCollection
    {
        return PermissionResource::collection($this->permissions->listPermissions($request->user()))
            ->additional(['success' => true, 'message' => 'Success']);
    }

    public function index(Request $request): JsonResponse
    {
        $rows = array_map(fn (array $item) => [
            'id' => $item['user']->id,
            'name' => $item['user']->name,
            'email' => $item['user']->email,
            'role' => $item['user']->role->value,
            'permissions' => $item['permissions'],
            'created_at' => $item['user']->created_at?->toIso8601String(),
        ], $this->permissions->listStaff($request->user()));

        return response()->json([
            'success' => true,
            'message' => 'Success',
            'data' => $rows,
        ]);
    }

    public function store(StoreStaffRequest $request): JsonResponse
    {
        $created = $this->permissions->createStaff($request->user(), $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Staff account created',
            'data' => [
                'id' => $created['user']->id,
                'name' => $created['user']->name,
                'email' => $created['user']->email,
                'role' => $created['user']->role->value,
                'permissions' => $created['permissions'],
                'created_at' => $created['user']->created_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function updatePermissions(UpdateStaffPermissionsRequest $request, int $id): JsonResponse
    {
        $updated = $this->permissions->updateStaffPermissions($request->user(), $id, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Staff permissions updated',
            'data' => [
                'id' => $updated['user']->id,
                'name' => $updated['user']->name,
                'email' => $updated['user']->email,
                'role' => $updated['user']->role->value,
                'permissions' => $updated['permissions'],
            ],
        ]);
    }
}
