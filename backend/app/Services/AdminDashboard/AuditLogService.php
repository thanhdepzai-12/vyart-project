<?php

namespace App\Services\AdminDashboard;

use App\Models\AuditLog;
use App\Models\User;
use App\Repositories\AdminDashboard\AuditLogRepository;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\Request;

class AuditLogService
{
    private const SENSITIVE_KEYS = [
        'password',
        'password_confirmation',
        'token',
        'access_token',
        'refresh_token',
        'session_token',
        'secret',
        'api_key',
        'license_key',
        'authorization',
        'credit_card',
    ];

    public function __construct(
        private readonly AuditLogRepository $logs,
    ) {}

    public function record(
        ?User $actor,
        string $module,
        string $action,
        ?string $targetType = null,
        string|int|null $targetId = null,
        ?string $description = null,
        array $metadata = [],
        ?Request $request = null,
    ): AuditLog {
        $req = $request ?? (app()->bound('request') ? app('request') : null);

        return $this->logs->create([
            'actor_id' => $actor?->id,
            'actor_email' => $actor?->email,
            'actor_role' => $actor?->role?->value,
            'module' => $module,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId !== null ? (string) $targetId : null,
            'description' => $description,
            'metadata' => $this->redactMetadata($metadata),
            'ip_address' => $req instanceof Request ? $req->ip() : null,
            'user_agent' => $req instanceof Request ? substr((string) $req->userAgent(), 0, 255) : null,
            'created_at' => now(),
        ]);
    }

    public function list(User $actor, array $filters, int $perPage = 25): LengthAwarePaginator|CursorPaginator
    {
        app(AdminPermissionService::class)->authorizeAdminOnly($actor);

        return $this->logs->paginate($filters, $perPage);
    }

    /**
     * Recursively redact any sensitive credential, token, or license key fields before persisting.
     */
    public function redactMetadata(array $data): array
    {
        $clean = [];
        foreach ($data as $key => $value) {
            $lowerKey = strtolower((string) $key);
            $isSensitive = false;
            foreach (self::SENSITIVE_KEYS as $needle) {
                if (str_contains($lowerKey, $needle)) {
                    $isSensitive = true;
                    break;
                }
            }

            if ($isSensitive) {
                $clean[$key] = '[REDACTED]';
            } elseif (is_array($value)) {
                $clean[$key] = $this->redactMetadata($value);
            } else {
                $clean[$key] = $value;
            }
        }

        return $clean;
    }
}
