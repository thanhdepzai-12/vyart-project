# MYFCam Laravel API

Backend Laravel 13 chạy với PHP 8.4.1 trở lên, Composer 2 và MySQL. React chạy từ thư mục gốc bằng Vite. Quy ước backend nằm ở [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).

Xem [cấu hình và nghiệp vụ Phase 2–6](../docs/PHASES_2_6.md), [danh sách API](../docs/API.md) và [OpenAPI](../docs/openapi.json).

## Chạy local trên Windows

1. Kiểm tra `php -v` và `composer -V` trong cùng PowerShell. Nếu PATH đang dùng PHP 8.2 của XAMPP, ưu tiên thư mục PHP 8.4 trước khi chạy Composer hoặc Artisan. Trên máy hiện tại, có thể đặt PATH riêng cho phiên PowerShell như sau.

    ```powershell
    $php84 = 'C:\laragon\bin\php\php-8.4.7-Win32-vs17-x64'
    $env:Path = "$php84;$env:Path"
    php -v
    ```

2. Tạo một database MySQL riêng cho phát triển, ví dụ `myfcam_dev` với `utf8mb4`, và tài khoản chỉ có quyền trên database đó. Từ thư mục `backend/` chạy các lệnh sau, rồi điền thông tin MySQL trong `.env`.

    ```powershell
    composer install
    if (!(Test-Path -LiteralPath .env)) {
     Copy-Item -LiteralPath .env.example -Destination .env
     php artisan key:generate
    }
    ```

3. Chạy migration trên database dev vừa cấu hình. Seed là tùy chọn và chỉ tạo danh mục, thương hiệu, sản phẩm demo ở `local` hoặc `testing`.

    ```powershell
    php artisan migrate
    php artisan db:seed
    .\scripts\serve-local.ps1
    ```

    Script bật OPcache nếu bản PHP có extension và kiểm tra thay đổi mã sau mỗi 2 giây. Script đọc kết nối cơ sở dữ liệu từ môi trường hiện tại và `.env`.

4. Mở `http://localhost:8000/up` để kiểm tra Laravel và `http://localhost:8000/api/v1/categories` để kiểm tra dữ liệu danh mục. Dùng nhất quán `localhost` cho frontend và backend khi kiểm tra Sanctum. Cấu hình `.env.example` cho phép frontend `http://localhost:5173`; đặt `FRONTEND_URL` và `SANCTUM_STATEFUL_DOMAINS` theo nơi triển khai. Production cần HTTPS, `APP_DEBUG=false` và `SESSION_SECURE_COOKIE=true`.

## Triển khai trên Railway

Kết nối service Laravel với repo GitHub, đặt Root Directory là `/backend` và Config File Path là `/backend/railway.json`. Cấu hình chạy migration trước khi mở bản deploy mới và kiểm tra endpoint `/up`. [Railway Config as Code](https://docs.railway.com/config-as-code/reference)

Thêm MySQL vào cùng project. Trong service Laravel, đặt `DB_CONNECTION=mysql`, `DB_URL=${{MySQL.MYSQL_URL}}` và một `APP_KEY` riêng cho môi trường online. Đặt `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_DRIVER=database`, `SESSION_SECURE_COOKIE=true`, `RAILPACK_PHP_EXTENSIONS=pdo_mysql,gd` và `RAILPACK_SKIP_MIGRATIONS=true` để migration chạy trong bước pre-deploy. [Railway MySQL](https://docs.railway.com/databases/mysql) · [Railpack PHP](https://railpack.com/languages/php)

Ảnh sản phẩm cần PHP GD hỗ trợ WebP. Đặt thêm `exif` trong `RAILPACK_PHP_EXTENSIONS` để chỉnh chiều xoay của ảnh JPEG chụp bằng điện thoại. Cấu hình `R2_ACCESS_KEY_ID` và `R2_SECRET_ACCESS_KEY` trong môi trường Laravel bằng khóa có quyền Object Read & Write đối với `R2_PUBLIC_BUCKET`. [Khóa S3 cho Cloudflare R2](https://developers.cloudflare.com/r2/get-started/s3/)

Khi Vercel chuyển tiếp `/api/*` và `/sanctum/*` tới Laravel, đặt `APP_URL` và `FRONTEND_URL` thành URL HTTPS của frontend. Đặt `SANCTUM_STATEFUL_DOMAINS` thành hostname của frontend và để `SESSION_DOMAIN` ở mặc định để trình duyệt lưu cookie theo host. [Vercel Rewrites](https://vercel.com/docs/routing/rewrites) · [Laravel Sanctum](https://laravel.com/docs/13.x/sanctum)

## API Phase 1

| Endpoint                   | Kết quả                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `GET /up`                  | Kiểm tra ứng dụng Laravel đã khởi động.                                                           |
| `GET /api/v1/categories`   | Danh mục đang hoạt động từ MySQL. `page` bắt đầu từ 1, `per_page` từ 1 đến 100 và mặc định là 20. |
| `GET /sanctum/csrf-cookie` | Cấp cookie CSRF cho luồng xác thực SPA.                                                           |

API danh mục trả `success`, `message`, `data`, `links` và `meta`. Các trường mỗi danh mục là `id`, `name`, `slug`, `description`. Tham số phân trang sai trả HTTP `422` kèm `errors` theo trường.

## Kiểm thử

```powershell
php artisan test
php vendor/bin/pint --test
```

Mặc định suite dùng SQLite trong bộ nhớ. Để chạy cùng suite với MySQL, tạo database test riêng `myfcam_test` trên loopback và cấp quyền riêng cho tài khoản test. Đặt `MYFCAM_TEST_MYSQL=1`, `DB_CONNECTION=mysql`, `DB_DATABASE=myfcam_test` cùng `DB_HOST`, `DB_PORT`, `DB_USERNAME` và `DB_PASSWORD` của tài khoản test trong phiên PowerShell riêng trước khi chạy test. Suite từ chối mọi database ngoài SQLite trong bộ nhớ và MySQL test đã chọn rõ ràng.
