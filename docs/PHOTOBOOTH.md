# MYFCam Photo Booth Studio & Frame Management (Phase 7)

Tài liệu đặc tả module Photo Booth trực tuyến và trình quản lý khung ảnh (Frame Editor) tích hợp song song vào hệ thống MYFCam, tuân thủ [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) và bảng màu MYFCam trong [`AGENTS.md`](../AGENTS.md).

## 1. Luồng kiến trúc

```text
React Storefront / Admin Frame Editor
  → /api/v1/photobooth/* | /api/v1/profile/photos/* | /api/v1/admin/photobooth/*
  → PhotoBoothServiceProvider (Routes, Policies, RateLimiter, R2 disks)
  → FormRequest → Controller → Service → Repository → Eloquent Model → MySQL
  → API Resource → JSON → React
```

- Toàn bộ quá trình bật camera, đếm ngược, áp 8 bộ lọc màu, cắt tỷ lệ `cover`/`contain` và ghép lớp khung PNG chạy trực tiếp trên trình duyệt (MediaDevices API + HTML5 Canvas API) ở độ phân giải gốc của khung.
- Khách chưa đăng nhập có thể chụp, áp bộ lọc, đổi khung tương thích và tải ảnh PNG/JPEG về thiết bị.
- Chỉ tải ảnh kết quả đã ghép lên bucket private Cloudflare R2 khi người dùng đăng nhập và bấm **Lưu vào tài khoản**. Không tự động upload ảnh gốc từ webcam.

## 2. Database Schema (MySQL)

```mermaid
erDiagram
    photobooth_frame_categories ||--o{ photobooth_frames : "chứa"
    users o|--o{ photobooth_frames : "tạo"
    photobooth_frames ||--o{ photobooth_sessions : "khởi tạo"
    users o|--o{ photobooth_sessions : "sở hữu (nullable)"
    photobooth_sessions ||--o{ photobooth_photos : "tạo ra"
    users ||--o{ photobooth_photos : "sở hữu riêng tư"

    photobooth_frame_categories {
        bigint id PK
        string name
        string slug UK
        boolean is_active
        int sort_order
    }
    photobooth_frames {
        bigint id PK
        bigint category_id FK
        string name
        string slug UK
        string frame_object_key
        string thumbnail_object_key "nullable"
        int canvas_width
        int canvas_height
        tinyint photo_count
        json layout_config
        boolean is_featured
        boolean is_active
        int sort_order
        bigint created_by FK "nullable"
        timestamp deleted_at
    }
    photobooth_sessions {
        bigint id PK
        bigint user_id FK "nullable"
        bigint frame_id FK
        json frame_config_snapshot
        string session_token_hash UK
        string status "started|completed|saved"
        timestamp created_at
        timestamp completed_at
    }
    photobooth_photos {
        bigint id PK
        bigint session_id FK
        bigint user_id FK
        string object_key UK
        string mime_type
        bigint file_size
        int width
        int height
        timestamp created_at
        timestamp deleted_at
    }
    photobooth_settings {
        bigint id PK
        string key UK
        json value
    }
```

## 3. Cloudflare R2 & Biến môi trường

Bổ sung vào `backend/.env` khi tích hợp R2 thật:

```env
PHOTOBOOTH_PUBLIC_DISK=r2_public
PHOTOBOOTH_PRIVATE_DISK=r2_private
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_ACCOUNT_ID=
R2_PUBLIC_BUCKET=
R2_PRIVATE_BUCKET=
R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
R2_PUBLIC_URL=https://cdn.myfcam.vn
```

Phân tách thư mục:
- Public bucket (`r2_public`): `photobooth/frames/`, `photobooth/thumbnails/`
- Private bucket (`r2_private`): `photobooth/results/`

### Lưu ý CORS trên R2 Public Bucket

Cần bật quy tắc CORS cho origin Frontend (`http://localhost:5173` ở local và domain production HTTPS) với method `GET`, `HEAD` để trình duyệt tải ảnh khung PNG với `crossOrigin="anonymous"` và xuất Canvas không gặp lỗi tainted canvas.

## 4. Danh sách API `/api/v1`

### Public Storefront
- `GET /api/v1/photobooth/categories` — Danh mục khung đang hoạt động (động từ MySQL).
- `GET /api/v1/photobooth/frames` — Danh sách khung đang hoạt động (hỗ trợ `category`, `featured`, `photo_count`, `search`, `per_page`).
- `GET /api/v1/photobooth/frames/{slug}` — Chi tiết khung đang hoạt động.
- `POST /api/v1/photobooth/sessions` — Bắt đầu phiên chụp (rate limit `photobooth-sessions`, đóng băng `frame_config_snapshot`, trả `session_token` một lần).
- `PATCH /api/v1/photobooth/sessions/{id}/complete` — Ghi nhận hoàn thành phiên chụp (xác minh bằng `session_token` hoặc chủ phiên).

### Customer (Sanctum)
- `POST /api/v1/photobooth/sessions/{id}/photos` — Lưu ảnh kết quả vào bucket private (xác minh `session_token` nếu nhận lại phiên khách ẩn danh).
- `GET /api/v1/profile/photos` — Thư viện ảnh cá nhân (phân trang, URL xem tạm thời).
- `GET /api/v1/profile/photos/{id}` — Chi tiết ảnh cá nhân (Policy: chỉ chủ sở hữu).
- `GET /api/v1/profile/photos/{id}/download` — Tạo Presigned URL tải ảnh có thời hạn ngắn.
- `DELETE /api/v1/profile/photos/{id}` — Xóa ảnh cá nhân và dọn object private trên R2.

### Admin / Staff (Sanctum + Policy)
- `GET|POST /api/v1/admin/photobooth/frames`
- `GET|PUT|DELETE /api/v1/admin/photobooth/frames/{id}` (`DELETE` chỉ dành cho Admin)
- `PATCH /api/v1/admin/photobooth/frames/{id}/status`
- `POST /api/v1/admin/photobooth/frames/{id}/duplicate`
- `GET|POST /api/v1/admin/photobooth/categories`
- `PUT|DELETE /api/v1/admin/photobooth/categories/{id}`
- `GET /api/v1/admin/photobooth/statistics?period=day|month|year`
- `GET|PUT /api/v1/admin/photobooth/settings` (`PUT` chỉ dành cho Admin)

## 5. Bảo mật & Quyền riêng tư

- Kiểm tra binary magic bytes PNG (`\x89PNG\r\n\x1a\n`), kích thước ảnh và kênh trong suốt alpha phía Backend; cảnh báo Admin nếu khung không có vùng trong suốt.
- Lưu `session_token_hash` (SHA-256) và đối chiếu bằng `hash_equals`; chỉ có ID phiên không thể nhận quyền phiên ẩn danh.
- `PhotoBoothPhotoPolicy` chỉ cho phép chính chủ (`user_id === photo.user_id`) xem/tải/xóa ảnh cá nhân. Admin có quyền xem thống kê tổng hợp nhưng không xem được ảnh cá nhân của khách.
- Giữ tệp khung cũ trên R2 khi vẫn còn phiên chụp tham chiếu trong `frame_config_snapshot`, và tự dọn tệp mới nếu ghi MySQL thất bại.
