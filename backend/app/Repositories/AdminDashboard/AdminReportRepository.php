<?php

namespace App\Repositories\AdminDashboard;

use App\Enums\UserRole;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Queries real database rows for all 8 Backend reports required in Master Prompt Section 20.
 */
class AdminReportRepository
{
    public const SUPPORTED_TYPES = [
        'products',
        'inventory',
        'sales_orders',
        'rental_orders',
        'customers',
        'revenue',
        'software',
        'licenses_subscriptions',
    ];

    public function buildDataset(string $type, array $filters = []): array
    {
        return match ($type) {
            'products' => $this->productsReport($filters),
            'inventory' => $this->inventoryReport($filters),
            'sales_orders' => $this->salesOrdersReport($filters),
            'rental_orders' => $this->rentalOrdersReport($filters),
            'customers' => $this->customersReport($filters),
            'revenue' => $this->revenueReport($filters),
            'software' => $this->softwareReport($filters),
            'licenses_subscriptions' => $this->licensesSubscriptionsReport($filters),
            default => throw new \InvalidArgumentException("Unsupported report type: {$type}"),
        };
    }

    private function productsReport(array $filters): array
    {
        $query = Product::query()->with(['category', 'brand'])->orderBy('id');
        $this->applyDateRange($query, $filters, 'created_at');
        if (($filters['status'] ?? '') === 'active') {
            $query->where('is_active', true);
        } elseif (($filters['status'] ?? '') === 'inactive') {
            $query->where('is_active', false);
        }

        $rows = $query->get()->map(fn (Product $p) => [
            'id' => $p->id,
            'sku' => $p->sku,
            'name' => $p->name,
            'category' => $p->category?->name ?? '—',
            'brand' => $p->brand?->name ?? '—',
            'sale_price' => $p->sale_price ?? 0,
            'status' => $p->is_active ? 'Đang hoạt động' : 'Tạm ẩn',
            'created_at' => $this->formatDate($p->created_at),
        ])->all();

        return [
            'type' => 'products',
            'title' => 'Báo cáo sản phẩm MYFCam',
            'columns' => [
                ['key' => 'id', 'label' => 'ID'],
                ['key' => 'sku', 'label' => 'SKU'],
                ['key' => 'name', 'label' => 'Tên sản phẩm'],
                ['key' => 'category', 'label' => 'Danh mục'],
                ['key' => 'brand', 'label' => 'Thương hiệu'],
                ['key' => 'sale_price', 'label' => 'Giá bán (VND)'],
                ['key' => 'status', 'label' => 'Trạng thái'],
                ['key' => 'created_at', 'label' => 'Ngày tạo'],
            ],
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function inventoryReport(array $filters): array
    {
        $hasStock = Schema::hasColumn('products', 'stock');
        $query = Product::query()->with('category')->orderBy('id');
        $status = $filters['status'] ?? '';
        if (in_array($status, ['active', 'inactive'], true)) {
            $query->where('is_active', $status === 'active');
        }

        $rows = $query->get()->map(fn (Product $p) => [
            'id' => $p->id,
            'sku' => $p->sku,
            'name' => $p->name,
            'category' => $p->category?->name ?? '—',
            'stock_quantity' => $hasStock ? (int) ($p->stock ?? 0) : 0,
            'sale_price' => (int) ($p->sale_price ?? 0),
            'status' => $p->is_active ? 'Đang bán' : 'Ngừng bán',
        ])->all();

        return [
            'type' => 'inventory',
            'title' => 'Báo cáo tồn kho MYFCam',
            'columns' => [
                ['key' => 'id', 'label' => 'ID'],
                ['key' => 'sku', 'label' => 'SKU'],
                ['key' => 'name', 'label' => 'Sản phẩm'],
                ['key' => 'category', 'label' => 'Danh mục'],
                ['key' => 'stock_quantity', 'label' => 'Tồn kho'],
                ['key' => 'sale_price', 'label' => 'Đơn giá (VND)'],
                ['key' => 'status', 'label' => 'Trạng thái'],
            ],
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function salesOrdersReport(array $filters): array
    {
        $columns = [
            ['key' => 'id', 'label' => 'Mã đơn'],
            ['key' => 'status', 'label' => 'Trạng thái đơn'],
            ['key' => 'payment_status', 'label' => 'Thanh toán'],
            ['key' => 'total_amount', 'label' => 'Tổng tiền (VND)'],
            ['key' => 'created_at', 'label' => 'Ngày đặt'],
        ];

        if (! Schema::hasTable('orders')) {
            return [
                'type' => 'sales_orders',
                'title' => 'Báo cáo đơn bán hàng',
                'columns' => $columns,
                'rows' => [],
                'module_ready' => false,
            ];
        }

        $totalCol = Schema::hasColumn('orders', 'total_amount') ? 'total_amount' : 'total';
        $query = DB::table('orders')->join('payments', 'payments.order_id', '=', 'orders.id')
            ->select('orders.*', 'payments.status as payment_status')->orderByDesc('orders.created_at');
        $this->applyDateAndStatus($query, $filters, 'orders.created_at', 'orders.status');

        $rows = $query->get()->map(fn ($row) => [
            'id' => $row->code ?? ('#'.$row->id),
            'status' => (string) ($row->status ?? ''),
            'payment_status' => (string) ($row->payment_status ?? 'unpaid'),
            'total_amount' => (int) ($row->{$totalCol} ?? 0),
            'created_at' => $this->formatDate($row->created_at),
        ])->all();

        return [
            'type' => 'sales_orders',
            'title' => 'Báo cáo đơn bán hàng',
            'columns' => $columns,
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function rentalOrdersReport(array $filters): array
    {
        $columns = [
            ['key' => 'id', 'label' => 'Mã đơn thuê'],
            ['key' => 'status', 'label' => 'Trạng thái thuê'],
            ['key' => 'rental_fee', 'label' => 'Tiền thuê (VND)'],
            ['key' => 'deposit_amount', 'label' => 'Tiền đặt cọc (VND)'],
            ['key' => 'created_at', 'label' => 'Ngày tạo'],
        ];

        if (! Schema::hasTable('rental_orders')) {
            return [
                'type' => 'rental_orders',
                'title' => 'Báo cáo đơn cho thuê thiết bị',
                'columns' => $columns,
                'rows' => [],
                'module_ready' => false,
            ];
        }

        $feeCol = 'rental_amount';
        $depCol = Schema::hasColumn('rental_orders', 'deposit_amount') ? 'deposit_amount' : null;
        $query = DB::table('rental_orders')->orderByDesc('created_at');
        $this->applyDateAndStatus($query, $filters, 'created_at', 'status');

        $rows = $query->get()->map(fn ($row) => [
            'id' => $row->code ?? ('#'.$row->id),
            'status' => (string) ($row->status ?? ''),
            'rental_fee' => (int) ($row->{$feeCol} ?? 0),
            'deposit_amount' => $depCol ? (int) ($row->{$depCol} ?? 0) : 0,
            'created_at' => $this->formatDate($row->created_at),
        ])->all();

        return [
            'type' => 'rental_orders',
            'title' => 'Báo cáo đơn cho thuê thiết bị',
            'columns' => $columns,
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function customersReport(array $filters): array
    {
        $query = User::query()
            ->where('role', UserRole::Customer->value)
            ->orderByDesc('created_at');

        $this->applyDateRange($query, $filters, 'created_at');

        $rows = $query->get()->map(fn (User $u) => [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->role->value,
            'verified' => $u->email_verified_at ? 'Đã xác minh' : 'Chưa xác minh',
            'created_at' => $this->formatDate($u->created_at),
        ])->all();

        return [
            'type' => 'customers',
            'title' => 'Báo cáo khách hàng MYFCam',
            'columns' => [
                ['key' => 'id', 'label' => 'ID'],
                ['key' => 'name', 'label' => 'Họ tên'],
                ['key' => 'email', 'label' => 'Email'],
                ['key' => 'role', 'label' => 'Vai trò'],
                ['key' => 'verified', 'label' => 'Xác minh email'],
                ['key' => 'created_at', 'label' => 'Ngày đăng ký'],
            ],
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function revenueReport(array $filters): array
    {
        $analytics = app(AdminAnalyticsRepository::class)->overview((string) ($filters['period'] ?? 'month'), 'Asia/Bangkok');
        $rev = $analytics['revenue'];

        $rows = [
            ['source' => 'Doanh thu bán hàng (thực nhận)', 'category' => 'Doanh thu thực', 'amount' => $rev['sales_revenue']],
            ['source' => 'Doanh thu cho thuê (không gồm tiền cọc)', 'category' => 'Doanh thu thực', 'amount' => $rev['rental_revenue']],
            ['source' => 'Doanh thu phần mềm Photo Booth', 'category' => 'Doanh thu thực', 'amount' => $rev['software_revenue']],
            ['source' => 'TỔNG DOANH THU THỰC NHẬN', 'category' => 'Tổng cộng', 'amount' => $rev['total_actual_revenue']],
            ['source' => 'Giá trị đơn hàng chưa thanh toán', 'category' => 'Chờ thanh toán', 'amount' => $rev['unpaid_order_value']],
            ['source' => 'Tiền đặt cọc cho thuê đang giữ (có thể hoàn)', 'category' => 'Tiền cọc (không tính doanh thu)', 'amount' => $rev['refundable_deposits_held']],
        ];

        return [
            'type' => 'revenue',
            'title' => 'Báo cáo doanh thu tổng hợp MYFCam',
            'columns' => [
                ['key' => 'source', 'label' => 'Khoản mục'],
                ['key' => 'category', 'label' => 'Phân loại'],
                ['key' => 'amount', 'label' => 'Số tiền (VND)'],
            ],
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function softwareReport(array $filters): array
    {
        $columns = [
            ['key' => 'id', 'label' => 'ID'],
            ['key' => 'name', 'label' => 'Phần mềm'],
            ['key' => 'status', 'label' => 'Trạng thái'],
            ['key' => 'created_at', 'label' => 'Ngày tạo'],
        ];

        if (! Schema::hasTable('software_products')) {
            return [
                'type' => 'software',
                'title' => 'Báo cáo phần mềm Photo Booth',
                'columns' => $columns,
                'rows' => [],
                'module_ready' => false,
            ];
        }

        $query = DB::table('software_products')->orderBy('id');
        $this->applyDateRange($query, $filters, 'created_at');
        $status = $filters['status'] ?? '';
        if (in_array($status, ['active', 'inactive'], true)) {
            if (Schema::hasColumn('software_products', 'is_active')) {
                $query->where('is_active', $status === 'active');
            } elseif (Schema::hasColumn('software_products', 'status')) {
                $query->where('status', $status);
            }
        }

        $rows = $query->get()->map(fn ($row) => [
            'id' => $row->id,
            'name' => (string) ($row->name ?? ''),
            'status' => isset($row->is_active) ? ($row->is_active ? 'active' : 'inactive') : ($row->status ?? 'active'),
            'created_at' => $this->formatDate($row->created_at),
        ])->all();

        return [
            'type' => 'software',
            'title' => 'Báo cáo phần mềm Photo Booth',
            'columns' => $columns,
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function licensesSubscriptionsReport(array $filters): array
    {
        $columns = [
            ['key' => 'id', 'label' => 'ID'],
            ['key' => 'user_id', 'label' => 'Mã khách hàng'],
            ['key' => 'status', 'label' => 'Trạng thái'],
            ['key' => 'expires_at', 'label' => 'Ngày hết hạn'],
            ['key' => 'created_at', 'label' => 'Ngày cấp'],
        ];

        if (! Schema::hasTable('software_licenses')) {
            return [
                'type' => 'licenses_subscriptions',
                'title' => 'Báo cáo License & Subscription',
                'columns' => $columns,
                'rows' => [],
                'module_ready' => false,
            ];
        }

        $query = DB::table('software_licenses')->orderByDesc('created_at');
        $this->applyDateRange($query, $filters, 'created_at');
        match ($filters['status'] ?? null) {
            'revoked' => $query->whereNotNull('revoked_at'),
            'expired' => $query->whereNull('revoked_at')->where('expires_at', '<=', now()),
            'active' => $query->whereNull('revoked_at')->where(fn ($active) => $active->whereNull('expires_at')->orWhere('expires_at', '>', now())),
            default => null,
        };

        // NEVER export raw full license keys in reports
        $rows = $query->get()->map(fn ($row) => [
            'id' => $row->id,
            'user_id' => $row->user_id ?? '',
            'status' => $row->revoked_at ? 'revoked' : ($row->expires_at && Carbon::parse($row->expires_at)->isPast() ? 'expired' : 'active'),
            'expires_at' => $row->expires_at ? $this->formatDate($row->expires_at) : 'Vĩnh viễn',
            'created_at' => $this->formatDate($row->created_at),
        ])->all();

        return [
            'type' => 'licenses_subscriptions',
            'title' => 'Báo cáo License & Subscription',
            'columns' => $columns,
            'rows' => $rows,
            'module_ready' => true,
        ];
    }

    private function applyDateAndStatus(object $query, array $filters, string $dateCol, string $statusCol): void
    {
        $this->applyDateRange($query, $filters, $dateCol);
        if (! empty($filters['status'])) {
            $query->where($statusCol, (string) $filters['status']);
        }
    }

    private function applyDateRange(object $query, array $filters, string $dateCol): void
    {
        if (! empty($filters['from'])) {
            $query->where($dateCol, '>=', Carbon::parse($filters['from'], 'Asia/Bangkok')->startOfDay()->utc());
        }
        if (! empty($filters['to'])) {
            $query->where($dateCol, '<', Carbon::parse($filters['to'], 'Asia/Bangkok')->startOfDay()->addDay()->utc());
        }
    }

    private function formatDate(\DateTimeInterface|string|null $value): string
    {
        return $value ? Carbon::parse($value, 'UTC')->setTimezone('Asia/Bangkok')->format('Y-m-d H:i') : '';
    }
}
