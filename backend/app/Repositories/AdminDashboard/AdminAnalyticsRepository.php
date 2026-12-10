<?php

namespace App\Repositories\AdminDashboard;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\Brand;
use App\Models\Category;
use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothPhoto;
use App\Models\PhotoBoothSession;
use App\Models\Product;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Real-DB cross-module dashboard analytics repository.
 * Queries live tables already migrated and safely adapts via Schema::hasTable()
 * as Phases 4-6 tables (orders, payments, rentals, software) come online.
 * Never returns fabricated/mock numbers and always separates actual paid revenue
 * from unpaid order value and refundable deposits.
 */
class AdminAnalyticsRepository
{
    public function overview(string $period = 'month', ?string $reportTimezone = null): array
    {
        $now = Carbon::now();
        $periodDate = $reportTimezone ? $now->copy()->setTimezone($reportTimezone) : $now->copy();
        $periodStart = (match ($period) {
            'day' => $periodDate->startOfDay(),
            'year' => $periodDate->startOfYear(),
            default => $periodDate->startOfMonth(),
        })->setTimezone($now->timezone);

        $lowStockThreshold = (int) (Setting::query()->where('key', 'inventory.low_stock_threshold')->value('value') ?? 5);

        $sales = $this->salesMetrics($periodStart, $now);
        $rentals = $this->rentalMetrics($periodStart, $now);
        $software = $this->softwareMetrics($periodStart, $now);
        $catalog = $this->catalogMetrics($lowStockThreshold);
        $photobooth = $this->photoboothMetrics($periodStart);
        $users = $this->userMetrics();
        $months6 = $this->sixMonthRevenueSeries($now);

        $totalActualRevenue = $sales['actual_revenue'] + $rentals['actual_revenue'] + $software['actual_revenue'];
        $totalUnpaidValue = $sales['unpaid_value'] + $rentals['unpaid_value'] + $software['unpaid_value'];

        return [
            'period' => $period,
            'generated_at' => $now->toIso8601String(),
            'revenue' => [
                'total_actual_revenue' => $totalActualRevenue,
                'sales_revenue' => $sales['actual_revenue'],
                'rental_revenue' => $rentals['actual_revenue'],
                'software_revenue' => $software['actual_revenue'],
                'unpaid_order_value' => $totalUnpaidValue,
                'refundable_deposits_held' => $rentals['refundable_deposits_held'],
                'currency' => 'VND',
            ],
            'months_6' => $months6,
            'orders_by_status' => $sales['by_status'],
            'top_products' => $sales['top_products'],
            'recent_orders' => $sales['recent_orders'],
            'inventory' => [
                'total_products' => $catalog['total_products'],
                'active_products' => $catalog['active_products'],
                'categories_count' => $catalog['categories_count'],
                'brands_count' => $catalog['brands_count'],
                'low_stock_threshold' => $lowStockThreshold,
                'low_stock_products' => $catalog['low_stock_products'],
            ],
            'rentals' => [
                'module_ready' => $rentals['module_ready'],
                'active_count' => $rentals['active_count'],
                'due_soon_count' => $rentals['due_soon_count'],
                'due_soon_items' => $rentals['due_soon_items'],
            ],
            'software' => [
                'module_ready' => $software['module_ready'],
                'active_licenses' => $software['active_licenses'],
                'expiring_subscriptions' => $software['expiring_subscriptions'],
            ],
            'photobooth' => $photobooth,
            'users' => $users,
            'recent_audit_count' => AuditLog::query()->where('created_at', '>=', $now->copy()->subDay())->count(),
        ];
    }

    private function salesMetrics(Carbon $periodStart, Carbon $now): array
    {
        if (! Schema::hasTable('payments')) {
            return ['module_ready' => false, 'actual_revenue' => 0, 'unpaid_value' => 0, 'by_status' => [], 'top_products' => [], 'recent_orders' => []];
        }

        $joined = DB::table('orders')->join('payments', 'payments.order_id', '=', 'orders.id');
        $active = (clone $joined)->where('orders.status', '!=', 'cancelled');
        $actualRevenue = (int) (clone $active)->where('payments.status', 'paid')
            ->whereBetween('payments.verified_at', [$periodStart, $now])->sum('payments.amount');
        $unpaidValue = (int) (clone $active)->whereIn('payments.status', ['unpaid', 'pending_verification', 'failed'])->sum('payments.amount');
        $byStatus = DB::table('orders')->selectRaw('status, COUNT(*) as count, SUM(total_amount) as total_amount')
            ->groupBy('status')->get()->map(fn ($row) => [
                'status' => (string) $row->status, 'count' => (int) $row->count, 'total_amount' => (int) $row->total_amount,
            ])->all();
        $topProducts = DB::table('order_items')->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.status', 'completed')->selectRaw('order_items.title as name, SUM(order_items.quantity) as units_sold')
            ->groupBy('order_items.title')->orderByDesc('units_sold')->limit(5)->get()->map(fn ($row) => [
                'name' => (string) $row->name, 'units_sold' => (int) $row->units_sold,
            ])->all();
        $recentOrders = $joined->latest('orders.created_at')->limit(8)
            ->get(['orders.id', 'orders.code', 'orders.status', 'orders.total_amount', 'orders.created_at', 'payments.status as payment_status'])
            ->map(fn ($row) => (array) $row)->all();

        return ['module_ready' => true, 'actual_revenue' => $actualRevenue, 'unpaid_value' => $unpaidValue,
            'by_status' => $byStatus, 'top_products' => $topProducts, 'recent_orders' => $recentOrders];
    }

    private function rentalMetrics(Carbon $periodStart, Carbon $now): array
    {
        if (! Schema::hasColumn('rental_orders', 'rent_paid_at')) {
            return ['module_ready' => false, 'actual_revenue' => 0, 'unpaid_value' => 0, 'refundable_deposits_held' => 0,
                'active_count' => 0, 'due_soon_count' => 0, 'due_soon_items' => []];
        }
        $active = DB::table('rental_orders')->where('status', '!=', 'cancelled');
        $renting = DB::table('rental_orders')->where('status', 'renting');
        $dueSoon = (clone $renting)->whereBetween('ends_at', [$now, $now->copy()->addDays(2)]);

        return [
            'module_ready' => true,
            'actual_revenue' => (int) (clone $active)->whereBetween('rent_paid_at', [$periodStart, $now])->sum('rental_amount'),
            'unpaid_value' => (int) (clone $active)->whereNull('rent_paid_at')
                ->where(fn ($query) => $query->where('status', '!=', 'pending')->orWhere('hold_expires_at', '>', $now))->sum('rental_amount'),
            'refundable_deposits_held' => (int) (DB::table('rental_orders')->whereIn('status', ['renting', 'returned'])
                ->selectRaw('COALESCE(SUM(deposit_received - deposit_refunded), 0) AS amount')->first()?->amount ?? 0),
            'active_count' => $renting->count(),
            'due_soon_count' => (clone $dueSoon)->count(),
            'due_soon_items' => $dueSoon->orderBy('ends_at')->limit(10)
                ->get(['id', 'status', 'ends_at as return_at'])->map(fn ($row) => (array) $row)->all(),
        ];
    }

    private function softwareMetrics(Carbon $periodStart, Carbon $now): array
    {
        if (! Schema::hasTable('software_purchases')) {
            return ['module_ready' => false, 'actual_revenue' => 0, 'unpaid_value' => 0, 'active_licenses' => 0, 'expiring_subscriptions' => 0];
        }
        $active = DB::table('software_licenses')->whereNull('revoked_at')
            ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', $now));
        $expiring = (clone $active)->join('software_plans', 'software_plans.id', '=', 'software_licenses.software_plan_id')
            ->whereIn('software_plans.kind', ['monthly', 'yearly'])
            ->whereBetween('software_licenses.expires_at', [$now, $now->copy()->addDays(14)]);

        return [
            'module_ready' => true,
            'actual_revenue' => (int) DB::table('software_purchases')->where('status', 'paid')
                ->whereBetween('verified_at', [$periodStart, $now])->sum('amount'),
            'unpaid_value' => (int) DB::table('software_purchases')->where('status', 'unpaid')->sum('amount'),
            'active_licenses' => $active->count(),
            'expiring_subscriptions' => $expiring->count(),
        ];
    }

    private function catalogMetrics(int $lowStockThreshold): array
    {
        $totalProducts = Product::query()->count();
        $activeProducts = Product::query()->where('is_active', true)->count();

        $lowStock = [];
        if (Schema::hasColumn('products', 'stock')) {
            $lowStock = Product::query()
                ->where('is_active', true)
                ->where('stock', '<=', $lowStockThreshold)
                ->orderBy('stock')
                ->limit(10)
                ->get(['id', 'name', 'sku', 'stock'])
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'name' => $p->name,
                    'sku' => $p->sku,
                    'stock_quantity' => (int) $p->stock,
                ])
                ->all();
        }

        return [
            'total_products' => $totalProducts,
            'active_products' => $activeProducts,
            'categories_count' => Category::query()->count(),
            'brands_count' => Brand::query()->count(),
            'low_stock_products' => $lowStock,
        ];
    }

    private function photoboothMetrics(Carbon $periodStart): array
    {
        if (! Schema::hasTable('photobooth_frames')) {
            return [
                'active_frames' => 0,
                'sessions_period' => 0,
                'completed_sessions_period' => 0,
                'saved_photos' => 0,
            ];
        }

        return [
            'active_frames' => PhotoBoothFrame::query()->where('is_active', true)->count(),
            'sessions_period' => PhotoBoothSession::query()->where('created_at', '>=', $periodStart)->count(),
            'completed_sessions_period' => PhotoBoothSession::query()
                ->where('created_at', '>=', $periodStart)
                ->whereIn('status', [PhotoBoothSession::STATUS_COMPLETED, PhotoBoothSession::STATUS_SAVED])
                ->count(),
            'saved_photos' => PhotoBoothPhoto::query()->count(),
        ];
    }

    private function userMetrics(): array
    {
        return [
            'total' => User::query()->count(),
            'customers' => User::query()->where('role', UserRole::Customer->value)->count(),
            'staff' => User::query()->where('role', UserRole::Staff->value)->count(),
            'admins' => User::query()->where('role', UserRole::Admin->value)->count(),
        ];
    }

    private function sixMonthRevenueSeries(Carbon $now): array
    {
        $start = $now->copy()->subMonths(5)->startOfMonth();
        $buckets = [];
        for ($i = 0; $i < 6; $i++) {
            $m = $start->copy()->addMonths($i);
            $buckets[$m->format('Y-m')] = [
                'key' => $m->format('Y-m'),
                'label' => 'T'.$m->format('n/y'),
                'sales' => 0,
                'rental' => 0,
                'software' => 0,
                'total' => 0,
            ];
        }

        $streams = [];
        if (Schema::hasTable('payments')) {
            $streams['sales'] = DB::table('payments')->join('orders', 'orders.id', '=', 'payments.order_id')
                ->where('payments.status', 'paid')->where('orders.status', '!=', 'cancelled')
                ->where('payments.verified_at', '>=', $start)->select('payments.verified_at as paid_at', 'payments.amount');
        }
        if (Schema::hasColumn('rental_orders', 'rent_paid_at')) {
            $streams['rental'] = DB::table('rental_orders')->where('status', '!=', 'cancelled')
                ->where('rent_paid_at', '>=', $start)->select('rent_paid_at as paid_at', 'rental_amount as amount');
        }
        if (Schema::hasTable('software_purchases')) {
            $streams['software'] = DB::table('software_purchases')->where('status', 'paid')
                ->where('verified_at', '>=', $start)->select('verified_at as paid_at', 'amount');
        }
        foreach ($streams as $kind => $query) {
            foreach ($query->cursor() as $row) {
                $key = Carbon::parse($row->paid_at)->format('Y-m');
                if (isset($buckets[$key])) {
                    $buckets[$key][$kind] += (int) $row->amount;
                    $buckets[$key]['total'] += (int) $row->amount;
                }
            }
        }

        return array_values($buckets);
    }
}
