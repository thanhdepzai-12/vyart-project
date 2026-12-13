# Tiến độ MYFCam

## Điều hướng và bố cục quản trị buồng chụp

- Thống nhất các tab quản trị Photo Booth tại `/admin?view=photobooth`. Đường dẫn cũ của khung ảnh, danh mục và trình sửa khung chuyển đến tab tương ứng.
- Thêm vùng đệm cho panel và khung riêng cho bảng. Trên điện thoại, bảng cuộn ngang bên trong panel. Đã kiểm tra 26 bài Vitest và các đường dẫn trên bản triển khai vyart.site.

## Cập nhật Tổng quan quản trị và trang tải phần mềm

- Đã triển khai dashboard Tổng quan dùng API hiện có `GET /api/v1/admin/dashboard/overview` và popup **Mã kích hoạt Photo Booth** tại `/download`.
- Trang tải phần mềm làm mới danh sách từ `GET /api/v1/downloads/software` khi người dùng quay lại cửa sổ. Đã xác minh tài khoản được cấp quyền thấy v4.0.4 và máy chủ trả đúng dữ liệu bộ cài qua yêu cầu tải một phần.
- Đã chạy 19 kiểm thử Vitest liên quan và kiểm tra bản triển khai bằng trình duyệt ở 1440 px và 390 px.

## Phát hành Photo Booth v4.0.4

- Đã phát hành bộ cài Windows v4.0.4 và cập nhật giao diện buồng chụp trên vyart.site. Nút tải PNG/JPEG lưu ảnh và kết thúc phiên.
- Tab **Bộ cài phần mềm** tự chọn MYFCam Photo Booth Desktop bằng `GET /api/v1/admin/software?slug=myfcam-photobooth-desktop`. Bộ lọc `slug` là tùy chọn và dùng kiểm tra đầu vào có sẵn của Laravel.
- Đã kiểm tra form quản trị trên web triển khai, phiên bản hiển thị qua API và SHA-256 của bộ cài trên máy chủ. Kiểm thử chức năng form và API đạt.

## Gói bán phần mềm động, bỏ khối thông tin phần mềm trong Admin & Thanh toán QR SePay

- **Backend (Laravel 13):** Thêm migration [2026_12_09_000002_add_details_to_software_plans.php](backend/database/migrations/2026_12_09_000002_add_details_to_software_plans.php) bổ sung cột `description`, `features` (JSON) cho bảng `software_plans` và gỡ ràng buộc duy nhất `(software_product_id, kind)` (kèm index riêng cho FK MySQL) để tạo nhiều gói bán song song. Cập nhật [SoftwarePlan.php](backend/app/Models/SoftwarePlan.php), [SavePlanRequest.php](backend/app/Http/Requests/Software/SavePlanRequest.php), [SoftwareRepository.php](backend/app/Repositories/Software/SoftwareRepository.php), [SoftwareService.php](backend/app/Services/Software/SoftwareService.php), [SoftwareController.php](backend/app/Http/Controllers/Api/V1/Software/SoftwareController.php), [SoftwareResource.php](backend/app/Http/Resources/Software/SoftwareResource.php) và [software.php](backend/routes/software.php) hỗ trợ `POST /admin/software/{id}/plans`, `PATCH /admin/software/plans/{planId}`, `DELETE /admin/software/plans/{planId}` (chặn xóa gói đã có giao dịch/bản quyền).
- **Quản trị `/admin?view=software`:** Cập nhật [LaravelSoftwarePanel.jsx](src/admin/commerce/LaravelSoftwarePanel.jsx) bỏ hoàn toàn khối **Thông tin phần mềm** (ảnh 2) và bước chọn/tạo phần mềm; gộp thành form tạo/sửa gói trực tiếp (tên gói, loại gói, giá tiền, thời hạn, số thiết bị, mô tả ngắn, danh sách quyền lợi theo từng dòng, bật/tắt mở bán, và hỗ trợ chuyển các gói cũ đang gắn phần mềm lẻ sang trang `/software`).
- **Cửa hàng `/software`, Thanh toán QR & Hồ sơ:** Cập nhật [Software.jsx](src/pages/Software.jsx) hiển thị động tất cả gói đang mở bán theo giá tăng dần cùng mô tả & danh sách quyền lợi tùy chỉnh; bấm mua gói trả phí chuyển thẳng sang `/checkout/payment?type=software&id={id}` quét QR SePay như luồng thanh toán sản phẩm. Cập nhật [CheckoutPayment.jsx](src/pages/CheckoutPayment.jsx) và [Profile.jsx](src/pages/Profile.jsx) hiển thị ngay mã Access Token `MFC-…` kèm nút sao chép sau khi xác nhận thanh toán, lưu vào **Lịch sử giao dịch → Phần mềm** và **Phần mềm của tôi** trong Hồ sơ.
- **Kiểm thử:** Backend PHPUnit đạt **67/67 pass (1.104 assertions)** và Laravel Pint pass; Frontend `npm test` đạt **18/18 Node + 72/72 Vitest pass**; `npm run build` pass.

## Tối ưu tốc độ trang sản phẩm, Cache 2 tầng & Thông báo dữ liệu mới

- **Backend (Laravel 13):** Thêm [catalog_cache.php](backend/config/catalog_cache.php) và [CatalogCacheService.php](backend/app/Services/Catalog/CatalogCacheService.php) để cache công khai cho `GET /api/v1/products`, `GET /api/v1/products/{key}`, `GET /api/v1/brands`, `GET /api/v1/categories` theo khóa chuẩn hóa tham số lọc/sắp xếp/tìm kiếm/phân trang, trả `ETag` (`304 Not Modified`), `X-Catalog-Version`, `X-Catalog-Cache` và loại trừ trường kho nội bộ (`stock`, `low_stock_threshold`) khỏi cache công khai. Thêm endpoint nhẹ `GET /api/v1/products/version` (`Cache-Control: no-store`, ~78 B) và tự động tăng phiên bản sau commit (`DB::afterCommit`) qua model hooks trên `Product`, `ProductImage`, `Category`, `Brand` (bao gồm cả đơn hàng checkout/hủy/hoàn tất và điều chỉnh tồn kho).
- **Frontend (React + Vite):** Thêm cache bền vững `localStorage` ([catalogCache.js](src/services/catalogCache.js)) kết hợp cache RAM ([apiClient.js](src/services/apiClient.js)), seed trước dữ liệu chi tiết từ cache danh sách, sửa lệch tham số `per_page=16` khi hover preload ở [routeModules.js](src/routeModules.js), ưu tiên tải ảnh hàng đầu (`loading="eager"`, `fetchPriority="high"`), `preconnect` tới Cloudflare R2 ở [index.html](index.html), và chính sách cache tài nguyên tĩnh + serve thẳng `index.html` cho SPA trong [backend/public/.htaccess](backend/public/.htaccess).
- **Thông báo cập nhật & Làm mới tại chỗ:** Thêm [catalogFreshness.js](src/services/catalogFreshness.js) (poll 30s khi tab mở + kiểm tra khi quay lại tab, đối chiếu fingerprint dữ liệu thật để tránh báo giả) và [CatalogUpdateToast.jsx](src/components/CatalogUpdateToast.jsx) (toast trắng góc dưới phải “Có dữ liệu sản phẩm mới” + nút “Làm mới” có icon quay, gộp nhiều cập nhật, giữ bộ lọc/trang/cuộn, xử lý lỗi & out-of-order).
- **Kiểm thử:** Backend `CatalogCacheTest` + `CommerceTest` + `CategoryIndexTest` đạt **18/18 pass (273 assertions)**; Frontend `npm test` đạt **18/18 Node + 56/56 Vitest pass**; `npm run build` pass.

## Thanh toán SePay

- Hàng chờ email chọn mẫu Resend theo loại giao dịch đã xác nhận. Đơn hàng dùng cấu hình `RESEND_ORDER_TEMPLATE` và đơn phần mềm dùng `RESEND_SOFTWARE_TEMPLATE` sau khi có mã access. Xem danh sách biến trong [hướng dẫn SePay](SEPAY.md).
- Thêm email Resend cho đơn hàng đã thanh toán và đơn phần mềm sau khi cấp bản quyền. Template biên nhận hiển thị chi tiết sản phẩm. Template Photo Booth gửi mã access đến người mua. Hàng chờ `purchase_emails` lưu nguyên tử cùng thanh toán, nội dung được mã hóa và tác vụ gửi chạy mỗi phút.
- Đã thêm kết nối độc lập cho admin nền tảng và từng cửa hàng Photo Booth. Thiết lập dùng OTP email, khóa HMAC được mã hóa và webhook thử riêng. Đơn giữ nguyên tài khoản và nội dung khi đổi kết nối.
- Checkout cửa hàng, gói phần mềm và màn hình kiosk đọc trạng thái từ hệ thống MYFCam. Khoản khớp đơn phần mềm vào hàng chờ cấp bản quyền. Quản trị viên và chủ booth có danh sách đối soát riêng. Xem [hướng dẫn triển khai và cài đặt SePay](SEPAY.md).
- `/checkout/payment` hiển thị QR, số tiền, thông tin sao chép và đồng hồ đếm ngược. API thanh toán đơn hàng và phần mềm trả `expires_at`, ẩn QR sau 5 phút đối với mã mới và xác nhận giao dịch theo thời điểm chuyển tiền ngân hàng ghi nhận. Trang tự cập nhật và hiển thị xác nhận sau khi API trả `paid`. Các mã SePay đã tạo giữ hạn đã cấp.
- Checkout chuyển khoản chỉ mở khi kết nối SePay nền tảng đang hoạt động. Đơn mới tạo mã SePay trong cùng giao dịch với việc ghi đơn. API `/api/v1/payments/options` giữ `bank_transfer` làm cờ khả dụng. Các API xem thanh toán trả `legacy` và không cung cấp QR hay thông tin chuyển khoản cho đơn cũ chưa có mã SePay. Quản trị vẫn có thể đối soát những giao dịch cũ đã phát sinh.
- Webhook SePay ghi nhận thanh toán và chuyển đơn hàng vật lý từ `pending` sang `confirmed` trong cùng giao dịch cơ sở dữ liệu. Lịch sử đơn ghi một lần xác nhận tự động. API đơn hàng tiếp tục trả `payment.status` và `status` để hiển thị riêng thanh toán và tiến độ xử lý.
- Kiểm thử checkout QR và bỏ chuyển khoản thủ công đạt 66 bài PHP, 18 bài Node, 69 bài Vitest và build production.

## Khôi phục mật khẩu và cấp quyền quản trị viên

- Callback `GET /api/v1/auth/google/callback` liên kết danh tính Google với tài khoản VYART có cùng địa chỉ Gmail khi email đã được xác minh ở cả hai bên. `GoogleAuthenticationService.php` giữ ID người dùng, mật khẩu và quyền hiện có. Các lần đăng nhập tiếp theo nhận diện theo mã Google đã liên kết trong `social_accounts`. Cơ chế dùng ràng buộc duy nhất hiện có của bảng và không cần migration.
- Tài khoản Google chưa có mật khẩu mở `/profile?tab=account#account-password`. `GET /api/v1/profile` trả `google_password_setup_available` trong 10 phút đầu của phiên Google nếu mật khẩu chưa được đặt. Sau khi `PUT /api/v1/auth/password` thành công, người dùng về trang chủ và giữ phiên đăng nhập. Lần sau vào cài đặt tài khoản sẽ thấy ô mật khẩu hiện tại. Lần đăng nhập Google tiếp theo mở trang chủ hoặc trang đã yêu cầu đăng nhập.
- Migration thêm `users.password_configured` với mặc định đã có mật khẩu cho tài khoản hiện hữu. Tài khoản cũ do Google tạo ngay khi xác minh và liên kết, chưa có dấu vết đặt lại hay đổi mật khẩu, được đưa vào luồng đặt lần đầu. `GooglePasswordSetup.php`, `AuthenticationService.php` và `PasswordRecoveryService.php` dùng trạng thái lưu trong cơ sở dữ liệu cùng quyền trong phiên.
- Quên mật khẩu tại `/login?mode=forgot` dùng mã email 6 số. `POST /api/v1/auth/forgot-password` yêu cầu mã, `POST /api/v1/auth/verify-password-reset-code` đổi mã hợp lệ lấy token dùng một lần, và `POST /api/v1/auth/reset-password` đặt mật khẩu mới, thu hồi phiên cũ. Bảng `password_reset_codes` chỉ lưu giá trị băm. Mã hết hạn sau 10 phút, chờ 60 giây để gửi lại, tối đa 5 lần thử mỗi mã.
- `PUT /api/v1/admin/users/{userId}/admin` cấp quyền trong mục **Người dùng**, ghi nhật ký và thu hồi phiên cũ của tài khoản được cấp. Migration thêm cột `root_admin` duy nhất trên `users`. Dùng `php artisan myfcam:grant-admin <email> --root` trên đúng hosting để chỉ định quản trị viên gốc; Admin được cấp qua web có toàn quyền quản trị cửa hàng và không có quyền cấp Admin.
- Bản cập nhật đã được triển khai lên `vyart.site` qua cPanel ngày 06/12/2026. Đã kiểm tra build, API và cấu hình sendmail trên hosting. Đã thêm SPF và DKIM tại DNS Tenten theo giá trị cPanel đề xuất. Kiểm thử luồng đổi mật khẩu dùng hộp thư giả lập. Việc nhận thư Gmail thực tế còn chờ kiểm tra.

## Giao diện gỗ trắng Photo Booth Desktop v4.0.1

- Buồng chụp dùng lại nền gỗ trắng và viền gỗ camera ở màn kết nối, chọn gói, chụp và nhận ảnh. Các màn kích hoạt tài khoản, quản trị và đăng nhập nhân viên dùng bảng màu vận hành hiện có.
- Đã đưa giao diện khách chụp lên `https://vyart.site/__booth` và kiểm tra màn chọn gói, camera, kết quả ở 1360 px và 390 px. Bản Windows 4.0.1 đóng gói cùng giao diện này và giữ định dạng thông tin ghép buồng của v4.

## Lối vào quản trị Photo Booth Desktop

- `/profile?tab=photobooth` mở phần quản trị Photo Booth và hiển thị địa chỉ máy chủ dùng khi ghép app Windows. `GET /api/v1/licenses/desktop-admin` trả `available` và mã định danh cửa hàng, dựa trên bản quyền còn hạn đã có mã của tài khoản đăng nhập. Mã kích hoạt và PIN vẫn lấy từ endpoint cấp mã hiện có.
- Máy chủ Node dùng `/admins?section=machines&workspace=…` và API `/__booth` tương thích với bộ cài Windows v4. `POST /api/v1/licenses/verify` nhận thêm `workspace` khi kích hoạt qua hosting và so khớp cửa hàng với chủ bản quyền. Mỗi cửa hàng có dữ liệu riêng. Nhân viên xác nhận khoản đã nhận trên bản hosting. Không thêm migration.
- `VITE_PHOTOBOOTH_SERVER_URL` trỏ tới origin của máy chủ Photo Booth. Tiến trình thử qua Wi-Fi truyền địa chỉ LAN khi build lại web. Mặc định trên máy chạy cục bộ là `http://localhost:5180`.
- Đã chạy bộ test Laravel với cấu hình đĩa R2 giả lập, kiểm tra đăng nhập qua Wi-Fi và nhận `available: true` từ endpoint mới. Test Node kiểm tra kích hoạt đúng tài khoản, cách ly cửa hàng, ghép máy, xác nhận thủ công và khôi phục trạng thái khi khởi động lại.
- Đã triển khai trên cPanel ngày 06/12/2026. Ứng dụng Node chạy tại `https://vyart.site/__booth`. Bản build web dùng `VITE_PHOTOBOOTH_SERVER_URL=https://vyart.site/__booth` để mở đúng trang quản trị. App Windows nhập origin `https://vyart.site` để gọi API ghép máy. Laravel chuyển hướng đường dẫn QR của bộ cài v4 đến ứng dụng Node.

## Bản thử Photo Booth qua Wi-Fi

- Bản thử trong outputs/myfcam-photobooth-desktop chạy bằng npm run preview:lan với PHP 8.4. Dữ liệu SQLite và kho ảnh thử được lưu riêng. Website hiện có chạy cùng với buồng chụp, trang quản trị và màn hình nhân viên.
- Web cấp mã access API sau khi xác nhận đơn Desktop. Chủ tài khoản xem mã từ giao dịch và danh sách bản quyền, đặt và xem lại PIN 4 số. Các endpoint desktop-credentials và desktop-pin kiểm tra quyền sở hữu. Endpoint licenses/desktop-pin/verify kiểm tra thiết bị đã kích hoạt và chỉ trả kết quả hợp lệ. Migration thêm hai trường mã hóa trên bảng software_licenses.
- Mục Nhân viên của bản thử Wi-Fi có nút xem/ẩn PIN. `POST /__booth/action/employee-pin` nhận `id`, kiểm tra phiên quản trị và trả `{ pin }` cho từng nhân viên. PIN mới được mã hóa trong kho dữ liệu bản thử và vẫn dùng giá trị băm để xác thực. Bản ghi cũ chỉ có giá trị băm trả `{ pin: null }` cho đến khi được đặt lại. Kiểm thử API xác nhận quyền truy cập, PIN bắt đầu bằng 0 và cập nhật PIN.
- Các buồng dùng chung trạng thái gói chụp, ca nhân viên và phiên qua Wi-Fi. QR thanh toán mô phỏng hết hạn sau 5 phút. Nhân viên nhận tiền mặt hoặc bù khoản chuyển thiếu rồi mở buồng. Ảnh được chụp theo lượt đã mua, chia sẻ qua QR trong thời gian phiên còn mở. Hộp thoại in dùng khổ thử 10 × 15 cm. Bản Electron sẽ đóng gói sau khi duyệt.
- Đã kiểm tra quyền xem mã, thiết bị và PIN trên Laravel. Kiểm thử API bản thử bao gồm khoản thiếu, bù tiền, giới hạn khung theo gói, chụp đúng số ảnh và hết hạn QR sau khi hoàn tất. API tài khoản, giao dịch và đường dẫn bản thử đã phản hồi qua địa chỉ Wi-Fi.

## Ảnh WebP cho danh mục sản phẩm

- Upload ảnh khi tạo sản phẩm hoặc thêm ảnh trong admin tự sinh WebP giữ tỷ lệ và vùng trong suốt. Bản danh sách tối đa 420 px theo cạnh dài và bản chi tiết tối đa 1.440 px.
- `product_images.card_object_key` lưu ảnh danh sách. API trả `img` và `images[].card_url` cho thẻ và ảnh thu nhỏ, `detail_img` và `images[].url` cho ảnh lớn. Laravel cần GD có hỗ trợ WebP và cặp khóa ghi vào bucket ảnh công khai.
- Đã chuyển 16 PNG sản phẩm trong bucket `myfcam-product-images`, cập nhật MySQL, SQLite preview và các liên kết ảnh trong lịch sử đơn, rồi xóa 16 PNG gốc. Tổng ảnh sản phẩm giảm từ 29,15 MB xuống 1,01 MB. Một số sản phẩm dùng chung bản ảnh danh sách khi nội dung trùng nhau.

## Mô tả và đánh giá sản phẩm

- Trang chi tiết hiển thị `products.description` cạnh ảnh. `ProductDescriptionSeeder` điền mô tả tiếng Việt theo SKU cho các sản phẩm hiện có chưa có mô tả.
- Migration `2026_12_03_000001` tạo `product_reviews`, với ràng buộc một đánh giá cho mỗi cặp sản phẩm và tài khoản. Trang chi tiết đọc điểm trung bình, số lượt theo từng mức sao và nhận xét qua API đánh giá.
- Khách xem đánh giá công khai. Tài khoản đăng nhập dùng `PUT` để tạo hoặc sửa đánh giá của chính mình.

## Ngừng nhận đơn thuê máy ảnh mới

- Gỡ quy trình thuê khỏi cửa hàng. URL `/rentals` chuyển sang `/products`.
- API ngừng báo giá và tạo đơn thuê mới. Các đơn đã có vẫn dùng được qua API lịch sử, hủy đơn và các thao tác quản trị.

## Photo Booth Desktop v3.0.0

- Kiosk nạp giao diện quản trị khi mở và ghép ảnh xem trước theo lần chọn cuối. Quản trị nhóm các mục vận hành, thiết lập và cung cấp lối tắt từ trang tổng quan.
- Mã QR mở trang xem riêng cho từng ảnh. Trang hỗ trợ tải ảnh và chia sẻ tệp bằng bảng chia sẻ của điện thoại. Quy trình thiết lập máy chủ HTTPS được ghi trong [Kho ảnh R2](DESKTOP-CLOUD-PHOTOS.md).

## Photo Booth Desktop v4.0.0

- Buồng Windows dùng luồng khách trong `outputs/myfcam-photobooth-desktop/src/preview/Kiosk.jsx`. Các màn quản trị và nhân viên dùng máy chủ web nội bộ với các đường dẫn `/admins` và `/employee`.
- Quản trị cấp access token riêng cho buồng tại `POST /__booth/action/issue-machine-access`. Máy xác minh qua `authorize-machine`, rồi gửi token và mã 6 số của cùng buồng qua `pair`. Ghép nối thành công tiêu thụ hai mã và cấp khóa thiết bị. App lưu khóa bằng Windows safeStorage. Buồng đã ghép nối từ bản web trước vẫn được nhận dạng bằng khóa đã lưu.
- Bản thử ở cổng 5180 chia sẻ gói chụp, thanh toán mô phỏng, phiên chụp và kho ảnh giữa ứng dụng Windows với web. Quản trị viên tiếp tục quản lý các phiên từ web.

## Phase 1 — Nền tảng Laravel/MySQL

Hoàn thành ngày 29/11/2026. Codex phụ trách Phase 1. Điểm vào backend là `backend/`, theo [kiến trúc đã thống nhất](ARCHITECTURE.md).

### Đã triển khai

- Laravel 13 với PHP từ 8.4.1, Composer lock, cấu hình MySQL và hướng dẫn Windows ở [`backend/README.md`](../backend/README.md).
- Middleware Sanctum SPA, CSRF và CORS cho origin được cấu hình. Model User có vai trò `customer`, `staff`, `admin` và mặc định `customer` khi tạo tài khoản.
- Migration tài khoản, phiên đăng nhập, cache, queue, token Sanctum và danh mục. Model, quan hệ, factory và seeder cho danh mục, thương hiệu, sản phẩm. Xem [ERD Phase 1](DATABASE.md).
- `GET /api/v1/categories` đọc danh mục đang hoạt động từ MySQL, trả JSON có phân trang. Luồng xử lý chạy qua `CategoryController`, `CategoryService`, `CategoryRepository`, `Category` và `CategoryResource`. Có `GET /up` và `GET /sanctum/csrf-cookie`.

Các thay đổi nằm ở `backend/app/`, `backend/bootstrap/app.php`, `backend/config/`, `backend/database/`, `backend/routes/` và `backend/tests/`. `backend/.env.example`, `backend/composer.json` và `backend/composer.lock` cung cấp cấu hình và dependency. `README.md`, `AGENTS.md` và `docs/DATABASE.md` được bổ sung thông tin để bàn giao.

### Kiểm thử

| Kiểm tra                                                               | Kết quả                                                                                                     |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm test`                                                             | 30/30 pass. Các luồng Firebase, EmailJS và ImgBB trong suite React dùng dữ liệu giả lập.                    |
| `npm run build`                                                        | Pass. Vite vẫn báo cảnh báo kích thước các chunk lớn.                                                       |
| Laravel test với SQLite trong bộ nhớ                                   | 8/8 pass, 38 assertions.                                                                                    |
| Laravel test với MySQL Community 8.4 trên database `myfcam_test` riêng | 8/8 pass, 38 assertions.                                                                                    |
| Migration và seed trên MySQL `myfcam_dev` riêng                        | 5 migration chạy thành công, seed tạo dữ liệu demo.                                                         |
| Kiểm tra HTTP trên Laravel kết nối MySQL                               | `/up` trả `200`, `/sanctum/csrf-cookie` trả `204`, `/api/v1/categories` đọc được hai trang từ database dev. |
| Laravel Pint và Composer platform requirements                         | Pass với PHP 8.4.7.                                                                                         |

### Bàn giao

- React tiếp tục dùng Firebase. Phase 2 phụ trách đăng nhập, Google OAuth, phân quyền và kết nối hồ sơ với Laravel. Phase 3 phụ trách API sản phẩm, kho và R2. Photo Booth Studio và Frame Management thuộc Phase 7.
- Cần xác nhận phạm vi dữ liệu Firebase muốn bảo toàn trước khi xây dựng quy trình nhập. Nền tảng hiện có dùng dữ liệu thử nghiệm riêng để kiểm tra Laravel và MySQL.
- `backend/.env` local đã được khởi tạo APP_KEY. Điền thông tin MySQL dev của môi trường làm việc theo hướng dẫn backend trước khi chạy Laravel ngoài phiên kiểm thử.

---

## Phase 7 — Photo Booth Studio & Frame Management (Song song)

Hoàn thành ngày 29/11/2026. Gemini phụ trách module Photo Booth độc lập để không xung đột với Phase 1–6 của Codex, tuân thủ [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) và [`AGENTS.md`](../AGENTS.md).

### Đã triển khai

- **Backend Laravel (`backend/`)**:
  - Cấu hình độc lập: `config/photobooth.php`, `routes/photobooth.php`, `app/Providers/PhotoBoothServiceProvider.php` (đăng ký route `/api/v1`, Policies, RateLimiter `photobooth-sessions` và cấu hình mặc định đĩa `r2_public`/`r2_private` khi chưa khai báo). Chỉ thêm 1 dòng provider vào `bootstrap/providers.php`.
  - 5 Migration (`2026_07_01_000001`..`000005`): `photobooth_frame_categories`, `photobooth_frames`, `photobooth_sessions`, `photobooth_photos`, `photobooth_settings`.
  - Seeder `database/seeders/PhotoBoothSeeder.php` (9 danh mục mặc định: Classic, Vintage, Korean Style, Couple, Birthday, Christmas, Tết, Minimalist, Custom).
  - Models (`PhotoBoothFrameCategory`, `PhotoBoothFrame`, `PhotoBoothSession`, `PhotoBoothPhoto`, `PhotoBoothSetting`), Policies (`PhotoBoothFramePolicy`, `PhotoBoothPhotoPolicy`), Repositories (`app/Repositories/PhotoBooth/*`), Services (`app/Services/PhotoBooth/*`), Form Requests (`app/Http/Requests/PhotoBooth/*`), API Resources (`app/Http/Resources/PhotoBooth/*`) và 6 Controllers (`app/Http/Controllers/Api/V1/PhotoBooth/*`).
- **Frontend React (`src/`)**:
  - Core & Service: `src/photobooth/composer.js` (8 bộ lọc màu, cắt tỷ lệ `cover`/`contain`, ghép Canvas độ phân giải gốc, kiểm tra kênh alpha PNG), `src/photobooth/camera.js` (MediaDevices + xử lý lỗi chi tiết + giải phóng MediaStream), `src/photobooth/sessionStore.js`, `src/services/photoboothService.js`.
  - Storefront: `src/pages/PhotoBooth.jsx` (`/photobooth`), `src/pages/PhotoBoothStudio.jsx` (`/photobooth/studio`), `src/pages/PhotoBoothResult.jsx` (`/photobooth/result`), `src/pages/ProfilePhotos.jsx` (`/profile/photos`).
  - Admin & Frame Editor: `src/admin/photobooth/FrameEditorCanvas.jsx` (kéo thả, đổi kích thước 4 góc, xoay, zoom, phím mũi tên, tọa độ X/Y/W/H, ghép ảnh mẫu), `src/admin/photobooth/FrameFormView.jsx`, `src/admin/photobooth/PhotoBoothPanel.jsx`, `src/pages/AdminPhotoBoothRoute.jsx` (`/admin/photobooth/frames`, `/create`, `/:id/edit`, `/categories`).
  - Styles scoped theo biến màu MYFCam: `src/styles/photobooth.css`.
  - Tài liệu chi tiết: [`docs/PHOTOBOOTH.md`](PHOTOBOOTH.md).

### Kiểm thử & Phân loại

- **Đã pass (Automated / Storage Fake / JSDOM)**:
  - `npm test`: 16 node unit tests + 25 Vitest UI tests (bao gồm 30 test cũ + 11 test mới cho Photo Booth) — **41/41 pass**.
  - `npm run build`: **Pass** (Vite production build tách chunk Photo Booth riêng).
  - Laravel Photo Booth tests (`tests/Feature/PhotoBooth`, `tests/Unit/PhotoBooth` trên SQLite in-memory + `Storage::fake('r2_public'|'r2_private')`): **9/9 pass (96 assertions)**.
- **Chưa kiểm thử dịch vụ thật (cần cấu hình môi trường thực tế)**:
  - Upload/tải Presigned URL và CORS thực tế trên Cloudflare R2 (chưa có `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_PUBLIC_URL`).
  - Chụp webcam thực tế trên thiết bị vật lý (camera trước/sau, Web Share API trên mobile HTTPS).
  - Lưu ảnh với phiên Sanctum đăng nhập thật từ React sau khi Phase 2 hoàn tất chuyển `AuthContext` từ Firebase sang Laravel Sanctum.

---

## Phase 8 — Dashboard quản trị, Phân quyền RBAC, Báo cáo Excel & Audit Log (Song song)

Hoàn thành ngày 29/11/2026. Gemini triển khai độc lập thông qua `AdminDashboardServiceProvider` và `routes/admin_dashboard.php` để không xung đột với Phase 2–6 của Codex.

### Đã triển khai

- **Backend Laravel (`backend/`)**:
  - 3 Migration độc lập (`2026_08_01_000001`..`000003`): `permissions`, `staff_permissions`, `settings`, `audit_logs` + `AdminDashboardSeeder` (12 quyền chuẩn + cấu hình cửa hàng/chuyển khoản/cho thuê/kho mặc định).
  - Route riêng `routes/admin_dashboard.php` + `AdminDashboardServiceProvider` (thêm 1 dòng trong `bootstrap/providers.php`).
  - Kiến trúc chuẩn `FormRequest → Controller → Service → Repository → Model → Resource` trong namespace `AdminDashboard`:
    - Thống kê tổng hợp từ DB thật (`GET /api/v1/admin/dashboard/overview?period=day|month|year`): tách rõ doanh thu thực nhận (bán/thuê/phần mềm), giá trị đơn chưa thanh toán và tiền đặt cọc hoàn lại; tự động hòa dữ liệu các bảng Phase 4–6 khi có mặt.
    - Quản lý nhân viên & ma trận quyền chi tiết (`GET /api/v1/admin/permissions`, `GET|POST /api/v1/admin/staff`, `PUT /api/v1/admin/staff/{id}/permissions`), chặn Customer/Staff vượt quyền và chặn Admin tự hạ quyền.
    - Quản lý danh mục & thương hiệu (`GET|POST|PUT|DELETE /api/v1/admin/catalog/{categories|brands}`), ngăn xóa khi còn sản phẩm.
    - Cài đặt hệ thống (`GET|PUT /api/v1/admin/settings`) và Nhật ký hoạt động (`GET /api/v1/admin/audit-logs`) với `AuditLogService` tự động redact mật khẩu, token và license key.
    - 8 loại báo cáo dữ liệu Backend (`GET /api/v1/admin/reports/{type}`) và xuất tệp `.xlsx` trực tiếp từ Laravel (`GET /api/v1/admin/reports/{type}/export`) bằng `XlsxWorkbookWriter` thuần PHP (không sửa `composer.lock`, chống formula injection, kiểm tra quyền `reports.export`).
- **Frontend React (`src/`)**:
  - API service tập trung: `src/services/adminService.js`.
  - Tổ chức lại sidebar `/admin` thành 5 nhóm gọn gàng giữ nguyên các mục cũ và bảng màu `--dash-*`.
  - Bổ sung 6 panel quản trị: `AdminAnalyticsPanel.jsx`, `CatalogMetaPanel.jsx`, `StaffPermissionsPanel.jsx`, `AuditLogsPanel.jsx`, `SystemSettingsPanel.jsx`, `BackendReportsPanel.jsx`.
  - Tài liệu chi tiết: [`docs/ADMIN_DASHBOARD.md`](ADMIN_DASHBOARD.md).

### Kiểm thử & Phân loại

- **Đã pass (Automated / SQLite in-memory / Vitest)**:
  - `npm test`: **44/44 pass** (16 node unit tests + 28 Vitest UI tests gồm 30 test gốc + 11 test Photo Booth + 3 test Phase 8 Admin Dashboard).
  - `npm run build`: **Pass** (Vite production build).
  - Laravel Phase 7 + Phase 8 tests (`tests/Feature/PhotoBooth`, `tests/Unit/PhotoBooth`, `tests/Feature/AdminDashboard`): **14/14 pass (179 assertions)**.
  - Laravel Pint trên toàn bộ file Phase 7 & Phase 8: **Pass**.
- **Lưu ý tích hợp tiếp theo**:
  - Các chỉ số đơn bán/đơn thuê/phần mềm trong `AdminAnalyticsRepository` và `AdminReportRepository` đang tự động trả `0` kèm cờ `module_ready: false` cho các bảng chưa chạy migration ở Phase 4–6; sẽ tự động lấy số liệu thật ngay khi Codex hoàn tất migration các phase đó.

### Hoàn thiện màn hình báo cáo ngày 02/12/2026

- Trang `/admin?view=reports` dùng bộ lọc tương ứng với từng loại báo cáo. Bảng phân 20 bản ghi mỗi trang và tệp Excel dùng cùng bộ lọc đang áp dụng. Giao diện tôn trọng hai quyền `reports.view` và `reports.export`.
- API báo cáo giữ các endpoint hiện có. Khoảng ngày và kỳ doanh thu dùng múi giờ `Asia/Bangkok`. Tiền cọc đang giữ và giá trị chưa thanh toán phản ánh số dư hiện tại. Báo cáo tồn kho và phần mềm lọc được trạng thái hoạt động hoặc tạm ẩn.
- Đã kiểm tra 8 bài kiểm thử giao diện báo cáo/dashboard, 7 bài kiểm thử Laravel Admin Dashboard trên SQLite và tải `.xlsx` trong Chrome. Build Vite thành công.

---

## Phase 2–6 — Tài khoản, bán hàng, cho thuê và phần mềm

Codex triển khai ngày 29/11/2026. Các module mới nằm trong `backend/app/{Http,Services,Repositories,Models}` và `backend/routes/{auth,catalog,sales,rentals,software}.php`, theo cùng quy ước Controller → Service → Repository → Model → MySQL. Migrations từ `2026_11_29_100000` đến `2026_11_29_151000`. Xem [ERD](DATABASE.md) và [API](API.md).

| Giai đoạn | Thay đổi đã triển khai                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 2         | Email/mật khẩu, OAuth Google qua Laravel, khôi phục/đổi mật khẩu, hồ sơ và phiên Sanctum. Tái sử dụng RBAC của Phase 8.                |
| 3         | Sản phẩm, lọc, sắp xếp, phân trang, danh mục/thương hiệu, ảnh qua R2, kho theo số lượng và theo serial.                                |
| 4         | Giỏ hàng theo tài khoản, kiểm tra giá, giữ/hoàn kho, đơn thủ công, COD, chuyển khoản, minh chứng riêng tư và xác nhận thanh toán.      |
| 5         | Báo giá và giữ lịch theo serial, ngăn trùng lịch/bán thiết bị đã giữ, bàn giao/nhận lại, bảo trì và ghi nhận cọc, hoàn cọc, tiền thuê. |
| 6         | Sản phẩm phần mềm, ảnh bìa, bản phát hành, gói dịch vụ, gia hạn chuyển khoản, mã và giới hạn thiết bị, tải có quyền.                   |

React thêm chế độ `VITE_BACKEND_MODE=laravel`, API client chung, kết nối lại danh mục, tài khoản, checkout, dashboard, cùng các trang `/rentals` và `/software`. Giao diện dùng lớp và màu đang có trong `AGENTS.md`. Phase 7 dùng chung phiên đăng nhập. Phase 8 đọc các bảng thật của Phase 4–6 và chỉ trả số liệu tài chính cho quyền `reports.view`.

### Kiểm chứng

- Laravel trên SQLite trong bộ nhớ và MySQL Community 8.4 riêng biệt đều **33/33 pass, 331 assertions**. Suite kiểm tra quyền, giá cũ, lặp checkout, hoàn kho, trùng lịch thuê, tải phần mềm theo license, doanh thu thuê tách khỏi cọc và hồi quy Phase 7–8.
- Migration chạy thành công trên schema MySQL dev riêng. Kiểm tra HTTP thực với MySQL qua CORS, `419` khi thiếu CSRF, cookie phiên HttpOnly, đăng ký, hồ sơ, giỏ, danh mục và đăng xuất.
- React **44/44 test pass**. Build cả chế độ Laravel và chế độ mặc định đều pass. Vite vẫn báo cảnh báo kích thước các chunk lớn. Laravel Pint pass.
- Đối chiếu 68 thao tác OpenAPI với route Laravel đã đăng ký.
- Đã xem trạng thái chưa có dữ liệu trên Chrome ở desktop 1440px cho trang thuê và mobile 390px cho trang phần mềm. Kiểm tra bố cục đăng nhập báo `GATE: FAIL 20` sau khi sửa heading, focus, diện tích bấm trên mobile và trạng thái menu. Các mục còn mở gồm bố cục login, header và footer theo tiêu chí trang marketing. Giao diện tiếp tục dùng bảng màu MYFCam.

### Phụ thuộc bên ngoài và bàn giao

- Google OAuth được test ở biên provider, mail reset dùng notification fake và R2 dùng storage fake. Các dịch vụ thật cần cấu hình credentials và chạy xác minh riêng. Thanh toán là xác nhận thủ công, dữ liệu chuyển khoản do quản trị cấu hình.
- Mặc định giữ Firebase. Chế độ Laravel dùng MySQL khi được bật. Chưa nhập tài khoản, dữ liệu sản phẩm hoặc đơn Firebase vào MySQL. Filesystem, trình duyệt và MySQL trong lượt kiểm tra dùng môi trường thử nghiệm riêng.
- Xem [cách bật Laravel và các quy tắc nghiệp vụ](PHASES_2_6.md), [OpenAPI](openapi.json) và [hướng dẫn Windows](../backend/README.md).

### Phiên đăng nhập cho dashboard Laravel ở chế độ Firebase

- Các khu quản trị dùng Laravel xác minh phiên qua `GET /api/v1/profile` trước khi tải dữ liệu. Khi cần đăng nhập, liên kết mở form Laravel tại `/login?backend=laravel` và trở về mục vừa mở sau khi đăng nhập. Các quyền theo vai trò tiếp tục được kiểm tra ở API.
- Thử nghiệm HTTP trên database riêng trả `401` khi chưa đăng nhập, `403` với tài khoản khách, `200` với Admin và `401` sau khi đăng xuất. React **46/46** và Laravel **33/33** test pass.

### Chuyển hẳn sang Laravel

- React dùng Laravel cho đăng nhập, danh mục, giỏ hàng, checkout, hồ sơ và toàn bộ quản trị. Dọn SDK, cấu hình, đường dẫn dữ liệu cũ và chuyển test giao diện sang hợp đồng API Laravel. Thiết lập frontend còn `VITE_API_BASE_URL` để chọn địa chỉ API.
- Tài khoản Admin local được ghi vào database preview đang phục vụ ứng dụng. Dữ liệu cũ trên dịch vụ bên ngoài được giữ tại nguồn, chưa nhập vào database Laravel.
- Kiểm tra sau khi chuyển đổi: React **45/45**, Laravel **33/33**, build thành công. Chrome đăng nhập bằng phiên Sanctum, tải thống kê, đăng xuất và chuyển khách về trang đăng nhập khi mở lại khu quản trị.

### Nhập danh mục cũ vào MySQL local

- Sao lưu 10 sản phẩm, 6 phụ kiện và 13 tệp PNG theo nội dung trong `.migration-backup/firebase-catalog-20261130T001928Z/`. Nhập vào `myfcam_dev` trên MySQL 8.4, cổng local `3307` bằng ID Firestore cũ để hỗ trợ URL cũ và nhập lại an toàn.
- Đã tải 16 object ảnh lên bucket Cloudflare R2 `myfcam-product-images` và xác nhận liên kết ảnh từ API catalog. Giữ tên, giá, lượt bán và cờ nổi bật. Mặt hàng hiển thị còn hàng dùng mức tồn tạm 1 vì nguồn cũ chỉ có cờ hết hàng.
- API Laravel MySQL ở `127.0.0.1:8001` trả đúng dữ liệu cho cả hai danh mục. Bản preview React tương ứng ở `127.0.0.1:5174`.
- Bản preview SQLite đang phục vụ `localhost:5173` cũng đã nhận bản sao 16 mặt hàng từ MySQL. Có bản sao SQLite cục bộ trước khi nhập. Đã kiểm tra API danh mục và Photo Booth trên cổng `8000`.

### Bộ khung Giáng sinh, Tết và Hoạt hình

- Bổ sung 18 khung theo [ma trận chủ đề và bố cục](PHOTOBOOTH-FRAMES.md). Manifest đi cùng PNG trong suốt và WebP xem trước. Seeder nạp khung qua `FrameService`, ghi MySQL bằng `FrameRepository` và dùng lại slug khi chạy lần sau.
- `GET /api/v1/photobooth/frames` nhận thêm `layout`. Mục chủ đề ở `/photobooth` tải theo `category` và `layout`. Studio dùng lại dữ liệu nhóm và trang kết quả truy vấn khung theo chủ đề cùng số ảnh đã chụp.
- Đã nạp bộ khung vào SQLite preview và MySQL `myfcam_dev`. Đối chiếu tệp trên Cloudflare R2 bằng SHA-256. Bucket ảnh công khai có CORS `GET` và `HEAD` cho hai frontend local `http://localhost:5173` và `http://127.0.0.1:5174`.
- Kiểm tra 9 nhóm tải riêng và chọn khung 2 ô trong Chrome. React 47 test, Photo Booth Laravel 10 test và build production đều qua.

### Kho ảnh R2 cho Photo Booth Desktop

- App `outputs/myfcam-photobooth-desktop` gửi ảnh ghép qua `/api/v1/desktop/photos`. API kiểm tra giao dịch đã thanh toán của `myfcam-photobooth-desktop` hoặc mã cũ `photobooth-pro`, thiết bị kích hoạt và quyền sở hữu. Kho ảnh dùng prefix theo tài khoản và ngày lưu. App quản trị hiển thị thư viện phân trang, lọc ngày và cho tải, xóa từng ảnh. Mã QR dùng liên kết tải 5 phút.
- Đã tạo bucket R2 `myfcam-desktop-photos`. Wrangler xác nhận URL `r2.dev` đang tắt và bucket chưa có domain công khai. Đã đặt tên bucket và endpoint trong cấu hình local, chạy migration `desktop_photos` trên SQLite preview và MySQL `myfcam_dev`.
- Build desktop, test IPC client và 36 test Laravel đều qua. Test lưu và tải dùng disk R2 giả lập. Quyền Wrangler hiện tại bị Cloudflare từ chối khi truy cập API cấp khóa. Luồng lưu thật cần khóa S3 riêng và địa chỉ Laravel HTTPS dành cho app khách hàng. Xem [cấu hình kho ảnh desktop](DESKTOP-CLOUD-PHOTOS.md).

### Gói bản quyền và bộ cài Photo Booth Desktop

- Bộ cài Windows x64 1.0.0 nằm ở `software/releases/MYFCam-PhotoBooth-Setup-1.0.0-x64.exe` trong bucket riêng `myfcam-software-installers`. Đã tải lại qua Wrangler và đối chiếu SHA-256 với bộ cài gốc.
- Khách nhận gói dùng thử hoặc mua gói trả phí trên `/software`, tạo mã kích hoạt trong Hồ sơ và tải bộ cài trên `/download`. `GET /api/v1/downloads/software` liệt kê các bản phát hành mà tài khoản có quyền tải. Endpoint theo ID cấp liên kết có hạn 5 phút.
- Admin tải và phát hành bộ cài dùng chung trong tab **Bộ cài ứng dụng**. Bộ cài thuộc phần mềm và các gói cấp bản quyền sử dụng phần mềm đó.
- Bản Windows 1.0.0 của Photobooth Pro đã phát hành trên MySQL local. Laravel ưu tiên bản sao trong storage riêng trên máy local và có thể nhận bộ cài mới vào đó khi thiếu khóa R2. Môi trường triển khai dùng cặp `R2_PRIVATE_ACCESS_KEY_ID` và `R2_PRIVATE_SECRET_ACCESS_KEY` hoặc khóa R2 chung.
- Bản Windows 1.0.2 đã phát hành trên web local và được lưu trong bucket riêng `myfcam-software-installers`. Hai bản tải xuống khớp SHA-256 với bộ cài. Chế độ `DESKTOP_PHOTO_LOCAL_ENABLED=true` chỉ hoạt động qua localhost trên môi trường local. Gói dùng thử còn hạn có thể lưu, xem và tải ảnh thử qua storage riêng. Đã kiểm tra toàn bộ luồng trên MySQL local và chạy 13 test Laravel cùng 2 test IPC.

### Chuẩn bị triển khai trên Tenten

- Build Vite với `VITE_API_BASE_URL=/api/v1` và đưa nội dung build vào `backend/public`. Document root của Plesk trỏ vào thư mục này.
- Laravel trả trang React khi mở trực tiếp `/`, `/admin` và `/download` nếu đã có `public/index.html`. Đã kiểm tra các đường dẫn này, phản hồi API `404`, lấy cookie Sanctum, chữ ký trang chia sẻ và `/up` trên PHP 8.4.7 tại máy local. Giữ cấu hình MySQL và R2 trong `.env` trên hosting.
- Commit mã nguồn lên nhánh `tenten`. GitHub Actions chạy kiểm thử React, build Vite và cập nhật nhánh `deploy/tenten`. Cấu hình Plesk lấy nhánh `deploy/tenten` với chế độ Automatic, rồi thêm Webhook URL của Plesk vào GitHub để tự lấy bản mới sau khi nhánh triển khai được cập nhật.
- Bản trên `deploy/tenten` có sẵn thư viện Composer production trong `backend/vendor` để Plesk lấy toàn bộ bản chạy Laravel qua Git. Workflow kiểm tra các route sản phẩm bằng PHP 8.4 trước khi cập nhật nhánh triển khai. Máy chủ vẫn cần PHP 8.4.1 trở lên và `.env` riêng để kết nối MySQL.
## Bỏ vai trò Nhân viên khỏi website và Photo Booth

- Website chỉ giữ vai trò Khách hàng và Quản trị viên. Đã gỡ menu Nhân viên, bộ lọc vai trò nhân viên, các API `/api/v1/admin/staff` và `/api/v1/admin/permissions`, cùng cơ chế phân quyền riêng cho nhân viên. Quyền cấp Admin vẫn do Quản trị viên gốc thực hiện. Nhật ký cũ vẫn hiển thị trong danh sách chung.
- Photo Booth chỉ dùng PIN của chủ cửa hàng để đăng nhập quản trị. Đã gỡ `/employee`, API quản lý hồ sơ/PIN nhân viên và đăng nhập ca nhân viên. Chủ cửa hàng tiếp tục xác nhận giao dịch thủ công, vận hành phiên chụp, cấp mã ghép máy và tải ảnh in lại trong các mục hiện có. Phiên quản trị và dữ liệu mỗi cửa hàng vẫn được kiểm tra riêng.
- Migration `2026_12_10_000003_retire_staff_access.php` bỏ `staff_permissions`, bảng danh mục quyền chỉ dùng cho phân quyền nhân viên và giá trị `staff` trong `users.role`. Tài khoản có nghiệp vụ khách hàng hoặc có dấu vết được chuyển từ Khách hàng sang Nhân viên sẽ giữ tài khoản Khách hàng và đăng nhập lại. Tài khoản chỉ làm nhân viên được xóa nếu không còn tham chiếu nghiệp vụ. Tài khoản cần giữ cho lịch sử được đặt `disabled_at`; nhà cung cấp xác thực, OAuth, khôi phục mật khẩu và token kiểm tra trạng thái này. `session_version` giúp vô hiệu hóa phiên cũ kể cả khi dùng session ngoài database. Lịch sử mua hàng, ảnh, giao dịch và nhật ký giữ nguyên tham chiếu. Mã nguồn hiện tại không có bảng hay luồng mời nhân viên riêng.

- Kiểm thử nâng cấp trên dữ liệu mẫu SQLite và MariaDB xác nhận giữ tài khoản chủ Photo Booth, gói đã mua và lịch sử nghiệp vụ, đồng thời thu hồi phiên cũ. Kiểm thử hosting dùng bản sao riêng để xác nhận loại bỏ hồ sơ và phiên nhân viên trong cả luồng thanh toán thủ công lẫn SePay. Các thao tác xóa chỉ được chạy trên dữ liệu thử.

### Chạy khi triển khai

1. Sao lưu MySQL và dữ liệu riêng của Photo Booth trước khi thay mã trên môi trường có dữ liệu thực. Với Photo Booth hosting, lưu thư mục `data` và khóa mã hóa theo cơ chế backup hiện có. Tạm dừng truy cập và tác vụ ghi trong lúc chuyển đổi để các phiên bản cũ không tạo thêm quyền.
2. Từ thư mục backend mới, chạy các lệnh bên dưới. Migration tự tạo thêm bản sao mã hóa các bản ghi liên quan trong `storage/app/private/retired-staff` trước khi xóa. Khóa ứng dụng hiện tại cần được giữ để đọc bản sao. Chỉ chạy migration này khi các migration nền đã có.

   ```sh
   php artisan migrate --path=database/migrations/2026_12_10_000003_retire_staff_access.php --force
   php artisan config:clear
   php artisan route:clear
   ```

3. Từ thư mục gốc của dịch vụ Photo Booth đang cài trên host, dùng phiên bản Node và cấu hình của dịch vụ để chạy lệnh bên dưới. Công cụ duyệt các cửa hàng, bỏ hồ sơ và phiên nhân viên trong trạng thái đã mã hóa và tạo bản sao `state.before-employee-removal-*` cạnh trạng thái từng cửa hàng. Bản preview LAN tự sao lưu và dọn `state.json` khi khởi động.

   ```sh
   node app.cjs --retire-employee-access
   ```

4. Sau khi khởi động lại, xác nhận Admin đăng nhập được, chủ cửa hàng vào được Phiên chụp và Kho ảnh, và đường dẫn/API cũ bị từ chối. Nếu phải khôi phục, dừng tác vụ ghi và phục hồi bản sao MySQL, dữ liệu Photo Booth và phiên bản ứng dụng tương ứng trong cùng thời điểm. Migration xóa dữ liệu không hỗ trợ `migrate:rollback` tự động.
