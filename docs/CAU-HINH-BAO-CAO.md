# Cấu hình môi trường website VYART

VYART dùng React và Vite cho giao diện, Laravel 13 cho API, Sanctum cho phiên đăng nhập và MySQL cho dữ liệu. Trình duyệt gọi API để đọc danh mục, quản lý tài khoản, đặt hàng và sử dụng Photo Booth. Laravel kết nối với Google OAuth, SePay, Resend và Cloudflare R2.

## Các nhóm cấu hình

| Nhóm | Biến cần mô tả trong báo cáo | Công dụng |
| --- | --- | --- |
| Frontend, `.env.example` | `VITE_API_BASE_URL`, `VITE_PHOTOBOOTH_SERVER_URL` | Địa chỉ API Laravel và máy chủ dùng để mở trang quản trị buồng chụp. Các biến `VITE_` được đưa vào bản build trình duyệt. |
| Ứng dụng, `backend/.env.example` | `APP_URL`, `FRONTEND_URL`, `APP_ENV`, `APP_DEBUG`, `APP_KEY` | URL backend và frontend, chế độ chạy, hiển thị lỗi và khóa mã hóa Laravel. `FRONTEND_URL` cũng xác định origin được phép gọi API qua CORS. |
| MySQL và phiên | `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `SANCTUM_STATEFUL_DOMAINS`, `SESSION_*` | MySQL lưu tài khoản, sản phẩm, đơn hàng và dữ liệu nghiệp vụ. Sanctum dùng cookie cho phiên đăng nhập website. |
| Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Laravel tiếp nhận callback OAuth và đăng nhập vào hệ thống tài khoản VYART. URL callback phải khớp với URL đăng ký trong Google Cloud Console. |
| Thanh toán SePay | `SEPAY_ENABLED`, `SEPAY_MODE`, `SEPAY_WEBHOOK_IPS`, `SEPAY_BOOTH_BRIDGE_SECRET` | Bật tích hợp, chọn môi trường, tùy chọn giới hạn IP gửi webhook và xác thực kết nối nội bộ giữa máy chủ Photo Booth với Laravel. |
| Email xác minh và khôi phục mật khẩu | `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS` | Laravel gửi mã OTP bằng mailer được chọn. Giá trị `log` dùng để đọc nội dung thư thử trong log khi chạy local. |
| Email giao dịch Resend | `RESEND_API_KEY`, `RESEND_FROM_ADDRESS`, `RESEND_FROM_NAME`, `RESEND_ORDER_TEMPLATE`, `RESEND_SOFTWARE_TEMPLATE` | Biên nhận cho đơn hàng dùng mẫu `invoice-paid`. Email cấp mã truy cập phần mềm dùng mẫu `payment-confirmation`. `RESEND_FROM_ADDRESS` thuộc tên miền gửi đã xác minh trên Resend. |
| Lưu ảnh Cloudflare R2 | `R2_ENDPOINT`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_DESKTOP_*`, `PHOTOBOOTH_RESULTS_ON_DESKTOP_R2` | Lưu tài nguyên công khai và ảnh Photo Booth riêng tư. Website lưu ảnh hoàn chỉnh dạng WebP lossless và tạo ảnh thu nhỏ riêng. Khách hàng và quản trị viên có thể tải PNG hoặc JPEG từ ảnh hoàn chỉnh. |
| Hiệu năng danh mục | `VITE_CATALOG_CACHE_TTL_MS`, `VITE_CATALOG_POLL_INTERVAL_MS`, `CATALOG_CACHE_*`, `CATALOG_*_CACHE_TTL` | Cache trình duyệt và cache API giúp tải danh mục nhanh hơn. Website kiểm tra phiên bản để nhận ra khi dữ liệu thay đổi. |
| Form liên hệ | `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY` | Cấu hình công khai của EmailJS cho form liên hệ nếu tính năng được bật. |

### Luồng QR SePay

1. Laravel tạo mã thanh toán và thông tin QR theo đơn hàng hoặc gói phần mềm.
2. SePay gửi webhook khi phát sinh giao dịch. Laravel kiểm tra chữ ký HMAC, mã giao dịch và số tiền trước khi ghi nhận thanh toán.
3. Trang thanh toán kiểm tra trạng thái đơn và chuyển sang màn hình thành công khi Laravel xác nhận. Hệ thống xếp biên nhận hoặc email chứa mã truy cập vào hàng chờ gửi qua Resend.

Tài khoản nhận tiền và khóa HMAC cho từng kết nối được cấu hình trong **Quản trị → Cài đặt thanh toán**. URL webhook có dạng `/api/v1/sepay/webhooks/{connection}`. Đường dẫn thêm `/test` dùng để kiểm tra kết nối. Xem thêm [hướng dẫn SePay](SEPAY.md).

## Địa chỉ triển khai dùng để minh họa

```dotenv
# Frontend Vite
VITE_API_BASE_URL=/api/v1
VITE_PHOTOBOOTH_SERVER_URL=https://vyart.site/__booth

# Backend Laravel
APP_ENV=production
APP_DEBUG=false
APP_URL=https://vyart.site
FRONTEND_URL=https://vyart.site
SANCTUM_STATEFUL_DOMAINS=vyart.site
SESSION_SECURE_COOKIE=true
GOOGLE_REDIRECT_URI=https://vyart.site/api/v1/auth/google/callback
PHOTOBOOTH_RESULTS_ON_DESKTOP_R2=true
```

## Dùng mã nguồn để chạy thử

- Sao chép `.env.example` ở thư mục gốc thành `.env.local`. Vite dùng `http://localhost:8000/api/v1` để kết nối với Laravel.
- Sao chép `backend/.env.example` thành `backend/.env`. Điền thông tin MySQL phát triển và tạo `APP_KEY` cho môi trường local bằng `php artisan key:generate` sau khi cài dependency.
- Dùng dữ liệu thử và khóa riêng của môi trường thử khi cần kiểm tra các tích hợp. Các trường bí mật trong bản mẫu được để trống hoặc đặt `null` để có thể chia sẻ mã nguồn làm báo cáo.
- Xem [hướng dẫn chạy frontend](../README.md), [hướng dẫn chạy API](../backend/README.md) và [kiến trúc backend](ARCHITECTURE.md) để biết cấu trúc thư mục và các lệnh cài đặt.
