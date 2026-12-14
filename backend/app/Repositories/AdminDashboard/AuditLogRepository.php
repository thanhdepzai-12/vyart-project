<?php

namespace App\Repositories\AdminDashboard;

use App\Models\AuditLog;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class AuditLogRepository
{
    public function create(array $attributes): AuditLog
    {
        return AuditLog::query()->create($attributes);
    }

    public function paginate(array $filters, int $perPage = 25): LengthAwarePaginator|CursorPaginator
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

        $limit = max(1, min(100, $perPage));
        if (($filters['pagination'] ?? null) === 'cursor' || array_key_exists('cursor', $filters)) {
            return $query->cursorPaginate(
                perPage: $limit,
                cursorName: 'cursor',
                cursor: isset($filters['cursor']) && is_string($filters['cursor']) && $filters['cursor'] !== ''
                    ? $filters['cursor']
                    : null,
            );
        }

        return $query->paginate($limit);
    }
}
