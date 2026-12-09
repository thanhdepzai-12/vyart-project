# MYFCam

MYFCam dùng React và Vite cho giao diện, Laravel 13 cho API, Sanctum cho phiên đăng nhập và MySQL cho dữ liệu. Tệp sản phẩm, Photo Booth, chứng từ và bản cài đặt dùng Cloudflare R2 theo cấu hình Laravel.

## Chạy local

Cần Node.js 22.12 trở lên, PHP 8.4.1 trở lên, Composer 2 và database MySQL phát triển. Thiết lập database, cài dependency và chạy Laravel trên cổng 8000 theo [hướng dẫn backend](backend/README.md).

Từ thư mục gốc, chạy:

```powershell
npm ci
if (!(Test-Path -LiteralPath .env.local)) {
  Copy-Item -LiteralPath .env.example -Destination .env.local
}
npm run dev
```

Mở [MYFCam](http://localhost:5173). Frontend mặc định gọi API ở `http://localhost:8000/api/v1`. Dùng cùng hostname `localhost` cho hai dịch vụ để trình duyệt gửi cookie Sanctum. Đặt `VITE_API_BASE_URL` khi đổi địa chỉ API.

## Tài khoản và quản trị

- Đăng nhập, đăng ký, đặt lại mật khẩu và Google OAuth dùng cùng hệ thống tài khoản Laravel. Cấu hình mail và Google OAuth ở backend.
- Sau khi tài khoản đã được đăng ký, người vận hành có thể chạy `php artisan myfcam:grant-admin email` trong thư mục `backend` và xác nhận database được cấu hình.
- Mở `/admin` để vào tổng quan, quản lý sản phẩm, kho, đơn bán, cho thuê, phần mềm, Photo Booth, nhân viên, báo cáo và cài đặt. Laravel kiểm tra quyền trên từng API.
- Các báo cáo tổng hợp và xuất Excel được tạo trên backend. Cửa hàng và quản trị dùng chung dữ liệu catalog, tồn kho và đơn hàng.

## Tài nguyên và triển khai

- Biến `VITE_` là cấu hình công khai của trình duyệt. Khóa MySQL, R2, Google OAuth và mail nằm trong cấu hình server. Form liên hệ dùng cấu hình EmailJS riêng của frontend.
- `npm run cache:images` đọc catalog công khai từ Laravel để tải bản sao ảnh dùng trong giao diện. Ảnh và mô hình đã có nằm trong `public/`.
- Chạy `npm run build` và phát hành thư mục `dist/`. Host SPA cần rewrite URL trang về `/index.html`. Cấu hình mẫu có trong `vercel.json` và `public/_redirects`.
- Cấu hình `FRONTEND_URL`, CORS, miền stateful của Sanctum và HTTPS ở môi trường triển khai. Xem [hợp đồng API](docs/API.md) và [kiến trúc backend](docs/ARCHITECTURE.md).

### Vercel

- Dùng preset Vite với thư mục phát hành `dist/`. Kết nối nhánh `main` của GitHub để cập nhật bản frontend khi có commit mới.
- Đặt `VITE_API_BASE_URL` trong môi trường Production của Vercel thành địa chỉ HTTPS của Laravel API, gồm hậu tố `/api/v1`. Laravel dùng database và cấu hình phiên của môi trường triển khai. Cấu hình miền frontend và API theo [hướng dẫn Sanctum](docs/PHASES_2_6.md).

## Kiểm thử

Chạy `npm test` cho React và `php artisan test` trong `backend/` cho Laravel. Frontend dùng dữ liệu API giả lập. Laravel mặc định dùng SQLite trong bộ nhớ; có thể dùng MySQL test riêng theo hướng dẫn backend.
