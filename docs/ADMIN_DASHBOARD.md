# MYFCam Admin Dashboard, RBAC, Audit Logs & Backend Reports (Phase 8)

Tài liệu đặc tả phân hệ Quản trị hệ thống MYFCam (Phase 8), tuân thủ [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) và quy chuẩn màu `/admin` (`--dash-*`) trong [`AGENTS.md`](../AGENTS.md).

## 1. Tổ chức điều hướng `/admin`

Sidebar quản trị được chia thành 5 nhóm gọn gàng để tránh rối menu cấp một:

1. **TỔNG QUAN**: Tổng quan cửa hàng (`overview`), Thống kê hệ thống MySQL (`analytics`).
2. **SẢN PHẨM & KHO**: Máy ảnh (`products`), Phụ kiện (`accessories`), Danh mục & Thương hiệu MySQL (`catalog`).
3. **BÁN HÀNG & ĐƠN**: Đơn hàng (`orders`).
4. **PHOTO BOOTH**: Photo Booth (`photobooth` — Tổng quan & thống kê, Khung ảnh & Frame Editor, Danh mục khung, Cài đặt).
5. **QUẢN TRỊ & HỆ THỐNG**: Người dùng (`users`), Nhân viên & Phân quyền (`staff`), Báo cáo & Xuất Excel (`reports`), Nhật ký hoạt động (`audit`), Cài đặt hệ thống (`settings`).

## 2. Database Schema bổ sung (Phase 8)

```mermaid
erDiagram
    users ||--o{ staff_permissions : "được cấp"
    permissions ||--o{ staff_permissions : "gán cho"
    users o|--o{ audit_logs : "thực hiện"
    users o|--o{ settings : "cập nhật"

    permissions {
        bigint id PK
        string name
        string slug UK
        string group
    }
    staff_permissions {
        bigint id PK
        bigint user_id FK
        bigint permission_id FK
        bigint granted_by FK "nullable"
    }
    settings {
        bigint id PK
        string group
        string key UK
        json value
        boolean is_public
        bigint updated_by FK "nullable"
    }
    audit_logs {
        bigint id PK
        bigint actor_id FK "nullable"
        string actor_email
        string actor_role
        string module
        string action
        string target_type
        string target_id
        json metadata "redacted"
        string ip_address
        timestamp created_at
    }
```

## 3. Ma trận phân quyền RBAC

- **Admin**: Toàn quyền hệ thống, không thể tự hạ quyền tài khoản đang đăng nhập.
- **Staff**: Chỉ truy cập các phân hệ được cấp trong `staff_permissions` (`dashboard.view`, `catalog.manage`, `inventory.manage`, `sales.manage`, `rentals.manage`, `payments.verify`, `software.manage`, `photobooth.manage`, `customers.view`, `reports.view`, `reports.export`, `audit_logs.view`). Nhân viên không thể tự cấp quyền Admin, quản lý nhân viên khác hoặc thay đổi `settings` hệ thống (`HTTP 403`).
- **Customer**: Bị chặn toàn bộ API `/api/v1/admin/*` (`HTTP 403`).

## 4. Thống kê & Báo cáo Excel Backend

- `GET /api/v1/admin/dashboard/overview?period=day|month|year`: Truy vấn trực tiếp dữ liệu thật từ MySQL (tách biệt **doanh thu thực nhận**, **giá trị đơn chưa thanh toán** và **tiền đặt cọc cho thuê có thể hoàn trả**). Các phân hệ Phase 4–6 (`orders`, `rental_orders`, `software_licenses`, `software_subscriptions`) tự động hòa dữ liệu ngay khi migration tương ứng chạy.
- `GET /api/v1/admin/reports/{type}` và `GET /api/v1/admin/reports/{type}/export`: Hỗ trợ đủ 8 loại báo cáo (`products`, `inventory`, `sales_orders`, `rental_orders`, `customers`, `revenue`, `software`, `licenses_subscriptions`), lọc theo `period`, `from`, `to`, `status`, kiểm tra quyền `reports.view` / `reports.export`, sinh tệp `.xlsx` trực tiếp trên Laravel (chống formula injection, giữ kiểu số VND) và ghi Audit Log mỗi lần xuất.

## 5. Nhật ký hoạt động (Audit Log) & Bảo mật

- `AuditLogService` tự động che giấu (`[REDACTED]`) mọi khóa nhạy cảm (`password`, `token`, `secret`, `api_key`, `license_key`, `session_token`, `authorization`) trước khi ghi vào bảng `audit_logs`.
- Mọi thao tác tạo nhân viên, đổi phân quyền, CRUD danh mục/thương hiệu, đổi cài đặt hệ thống và xuất báo cáo Excel đều được ghi nhận đầy đủ kèm `actor_id`, `actor_role`, `ip_address` và thời điểm thực hiện.
