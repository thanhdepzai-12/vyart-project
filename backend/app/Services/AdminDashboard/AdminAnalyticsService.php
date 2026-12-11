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
        $this->permissions->authorizeAdminOnly($actor);

        $safePeriod = in_array($period, ['day', 'month', 'year'], true) ? $period : 'month';

        $overview = $this->analytics->overview($safePeriod);
        $overview['finance_visible'] = true;

        return $overview;
    }
}
