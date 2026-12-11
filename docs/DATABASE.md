# Database MYFCam

## Phase 1

MySQL là nguồn dữ liệu của Laravel. Schema đợt đầu dành cho tài khoản và danh mục. Các bảng kho, đơn bán, thanh toán, cho thuê, phần mềm và Photo Booth sẽ được bổ sung bằng migration trong phase tương ứng.

```mermaid
erDiagram
    users ||--o{ sessions : "có"
    categories ||--o{ products : "phân loại"
    brands o|--o{ products : "gắn nhãn"

    users {
        bigint id PK
        string email UK
        string password
        enum role
        timestamp email_verified_at
    }
    sessions {
        string id PK
        bigint user_id FK "nullable"
    }
    categories {
        bigint id PK
        string name
        string slug UK
        boolean is_active
    }
    brands {
        bigint id PK
        string name
        string slug UK
    }
    products {
        bigint id PK
        bigint category_id FK
        bigint brand_id FK "nullable"
        string sku UK
        string slug UK
        bigint sale_price "VND nguyên, nullable"
        boolean is_active
        timestamp deleted_at
    }
```

- Tài khoản mới mặc định là `customer`. Ba vai trò ban đầu là `customer`, `staff` và `admin`. Phase 2 sẽ bổ sung các luồng xác thực và cách gán quyền nhân viên.
- Một sản phẩm có một danh mục. Thương hiệu được phép để trống khi chưa xác định. Ràng buộc khóa ngoại ngăn xóa danh mục đang được sản phẩm sử dụng.
- `sale_price` lưu đồng Việt Nam dưới dạng số nguyên không âm. `null` là chưa có giá bán. Sản phẩm hỗ trợ xóa mềm. Quy tắc giữ kho và snapshot giá đơn hàng sẽ nằm trong schema đơn bán và kho.
- Schema hạ tầng Laravel còn có password reset, cache và queue. Dữ liệu seed là dữ liệu phát triển và chỉ chạy ở `local` hoặc `testing`.
- React đọc và ghi dữ liệu qua Laravel API. Các cột ánh xạ ID sản phẩm cũ được giữ để tra cứu những URL đã có dữ liệu ánh xạ.

## Phase 2–6

```mermaid
erDiagram
    users ||--o{ social_accounts : "đăng nhập qua"
    users ||--o| carts : "có giỏ"
    users ||--o{ orders : "đặt"
    users ||--o{ rental_orders : "thuê"
    products ||--o{ product_images : "có ảnh"
    products ||--o{ inventory_movements : "thay đổi kho"
    products ||--o{ inventory_units : "có serial"
    orders ||--|{ order_items : "gồm"
    orders ||--|| payments : "thanh toán"
    orders ||--o{ order_status_histories : "ghi trạng thái"
    payments ||--o{ payment_proofs : "có minh chứng"
    payments ||--o{ payment_events : "ghi thay đổi"
    order_items }o--|| products : "tham chiếu"
    inventory_units ||--o{ rental_orders : "được giữ theo lịch"
    rental_orders ||--o{ rental_events : "ghi bàn giao"
    software_products ||--o{ software_plans : "có gói"
    software_products ||--o{ software_releases : "phát hành"
    software_plans ||--o{ software_purchases : "giao dịch"
    software_plans ||--o{ software_licenses : "cấp quyền"
    software_licenses ||--o{ software_activations : "giới hạn thiết bị"
    software_releases ||--o{ software_downloads : "ghi phát URL"
```

- `social_accounts` có khóa duy nhất theo cặp nhà cung cấp và định danh OAuth. Laravel dùng `permissions` và `staff_permissions` của Phase 8 để quyết định quyền nhân viên.
- `carts.items` lưu các ID sản phẩm và số lượng để đồng bộ giỏ theo tài khoản. Giá và snapshot đơn nằm ở `order_items`. `orders` lưu `customer_info`, khóa idempotency theo người dùng và thời điểm hết hạn giữ hàng nếu được bật.
- `rental_orders` lưu một serial trên mỗi lịch cùng thời điểm nhận/trả, thời hạn giữ chỗ, giá thuê, tiền cọc, phụ phí và biên nhận tiền thuê. Mọi nghiệp vụ cạnh tranh cùng sản phẩm dùng khóa hàng MySQL trước khi chọn hoặc cập nhật serial.
- `software_purchases` giữ snapshot gói tại thời điểm mua. `software_licenses` giữ hạn sử dụng và quyền truy cập đã cấp, kể cả các kỳ gia hạn. `software_activations` chỉ lưu hash mã thiết bị. Các bảng nhận ảnh và file lưu object key, quyền truy cập được kiểm tra trước khi cấp URL riêng tư.

## Phase 7 — Photo Booth Studio & Frame Management

Đã bổ sung 5 bảng bằng các migration độc lập (`2026_07_01_000001`..`000005`), dùng một nguồn dữ liệu duy nhất cho khung ảnh (không dùng bảng `photobooth_templates` trùng lặp):

- `photobooth_frame_categories`: danh mục khung động (9 danh mục mặc định qua `PhotoBoothSeeder`).
- `photobooth_frames`: khung PNG, kích thước gốc, `photo_count`, `layout_config` (JSON), soft delete.
- `photobooth_sessions`: phiên chụp (`user_id` nullable), `frame_config_snapshot` (JSON), `session_token_hash`, trạng thái `started` / `completed` / `saved`.
- `photobooth_photos`: ảnh kết quả riêng tư lưu object key R2 private, soft delete.
- `photobooth_settings`: cấu hình giới hạn dung lượng, độ phân giải và TTL presigned URL.

Xem ERD chi tiết và hợp đồng API tại [`docs/PHOTOBOOTH.md`](PHOTOBOOTH.md).

## Phase 8 — Admin Dashboard, RBAC, Settings & Audit Logs

Đã bổ sung 4 bảng bằng các migration độc lập (`2026_08_01_000001`..`000003`) để không xung đột với Phase 2–6 của Codex:

- `permissions` & `staff_permissions`: 12 quyền chi tiết theo phân hệ (seed bởi `AdminDashboardSeeder`) và bảng gán quyền cho tài khoản `staff`.
- `settings`: cấu hình hệ thống (thông tin cửa hàng, tài khoản ngân hàng chuyển khoản, chính sách đặt cọc/phí phạt thuê, ngưỡng tồn kho).
- `audit_logs`: nhật ký thao tác quản trị (tự động redact mật khẩu, token, API key và license key).

Xem ERD chi tiết và danh sách endpoint tại [`docs/ADMIN_DASHBOARD.md`](ADMIN_DASHBOARD.md).
