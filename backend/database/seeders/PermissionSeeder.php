<?php

namespace Database\Seeders;

use App\Models\Permission;
use Illuminate\Database\Seeder;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            ['slug' => 'dashboard.view', 'name' => 'Xem bảng điều khiển', 'group' => 'dashboard', 'description' => 'Xem các chỉ số vận hành và thống kê tổng quan.'],
            ['slug' => 'catalog.manage', 'name' => 'Quản lý danh mục & sản phẩm', 'group' => 'catalog', 'description' => 'Thêm, sửa danh mục, thương hiệu và sản phẩm.'],
            ['slug' => 'inventory.manage', 'name' => 'Quản lý kho hàng', 'group' => 'inventory', 'description' => 'Theo dõi tồn kho, nhập xuất và cảnh báo hết hàng.'],
            ['slug' => 'sales.manage', 'name' => 'Xử lý đơn bán hàng', 'group' => 'sales', 'description' => 'Xem và cập nhật trạng thái giao hàng cho đơn bán.'],
            ['slug' => 'rentals.manage', 'name' => 'Xử lý đơn cho thuê', 'group' => 'rentals', 'description' => 'Quản lý lịch thuê, bàn giao và nhận lại thiết bị.'],
            ['slug' => 'payments.verify', 'name' => 'Xác nhận thanh toán', 'group' => 'payments', 'description' => 'Kiểm tra minh chứng chuyển khoản và xác nhận COD.'],
            ['slug' => 'software.manage', 'name' => 'Quản lý phần mềm & license', 'group' => 'software', 'description' => 'Quản lý phiên bản phần mềm, gói dịch vụ và bản quyền.'],
            ['slug' => 'photobooth.manage', 'name' => 'Quản lý Photo Booth', 'group' => 'photobooth', 'description' => 'Quản lý khung ảnh, danh mục khung và thống kê sử dụng.'],
            ['slug' => 'customers.view', 'name' => 'Tra cứu khách hàng', 'group' => 'customers', 'description' => 'Xem danh sách khách hàng và lịch sử giao dịch.'],
            ['slug' => 'reports.view', 'name' => 'Xem báo cáo tài chính', 'group' => 'reports', 'description' => 'Xem báo cáo doanh thu và vận hành nhạy cảm.'],
            ['slug' => 'reports.export', 'name' => 'Xuất báo cáo Excel', 'group' => 'reports', 'description' => 'Tải tệp Excel tổng hợp từ dữ liệu Backend.'],
            ['slug' => 'audit_logs.view', 'name' => 'Xem nhật ký hoạt động', 'group' => 'system', 'description' => 'Tra cứu lịch sử thao tác quản trị hệ thống.'],
        ];

        foreach ($permissions as $item) {
            Permission::query()->firstOrCreate(
                ['slug' => $item['slug']],
                [
                    'name' => $item['name'],
                    'group' => $item['group'],
                    'description' => $item['description'],
                ],
            );
        }
    }
}
