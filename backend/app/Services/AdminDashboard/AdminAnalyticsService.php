<?php

namespace App\Services\AdminDashboard;

use App\Models\User;
use App\Repositories\AdminDashboard\AdminAnalyticsRepository;

class AdminAnalyticsService
{
    public function __construct(
        private readonly AdminAnalyticsRepository $analytics,
        private readonly AdminPermissionService $permissions,
    ) {}

    public function overview(User $actor, string $period = 'month'): array
    {
        $this->permissions->authorize($actor, 'dashboard.view');

        $safePeriod = in_array($period, ['day', 'month', 'year'], true) ? $period : 'month';

        $overview = $this->analytics->overview($safePeriod);
        $overview['finance_visible'] = $this->permissions->hasPermission($actor, 'reports.view');
        if (! $overview['finance_visible']) {
            unset($overview['revenue'], $overview['months_6']);
            foreach (['recent_orders', 'orders_by_status'] as $key) {
                $overview[$key] = array_map(fn (array $row) => array_diff_key($row, ['total_amount' => true]), $overview[$key]);
            }
        }

        return $overview;
    }
}
