<?php

namespace App\Repositories\AdminDashboard;

use App\Models\AuditLog;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class AuditLogRepository
{
    public function create(array $attributes): AuditLog
    {
        return AuditLog::query()->create($attributes);
    }

    public function paginate(array $filters, int $perPage = 25): LengthAwarePaginator
    {
        $query = AuditLog::query()->orderByDesc('created_at')->orderByDesc('id');

        if (! empty($filters['module'])) {
            $query->where('module', (string) $filters['module']);
        }

        if (! empty($filters['action'])) {
            $query->where('action', 'like', '%'.trim((string) $filters['action']).'%');
        }

        if (! empty($filters['actor'])) {
            $term = '%'.trim((string) $filters['actor']).'%';
            $query->where('actor_email', 'like', $term);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('created_at', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('created_at', '<=', (string) $filters['to']);
        }

        return $query->paginate(max(1, min(100, $perPage)));
    }
}
