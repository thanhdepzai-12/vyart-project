# MYFCam Phase 2–6

## Chạy Laravel trên môi trường phát triển

- Dùng PHP 8.4.1 trở lên, Composer 2, MySQL và Node.js. Làm theo [hướng dẫn backend](../backend/README.md), chạy `composer install` và `php artisan migrate` trên database riêng. `php artisan db:seed` là bước tùy chọn cho local/test.
- Đặt `VITE_API_BASE_URL=http://localhost:8000/api/v1` vào `.env.local` của React. Trong `backend/.env`, chỉnh `APP_URL`, `FRONTEND_URL`, `SANCTUM_STATEFUL_DOMAINS` và MySQL theo môi trường. Dùng cùng hostname cho frontend và API. Khi chạy production trên hai subdomain, cấu hình miền session, cookie Secure và HTTPS theo kiến trúc cookie Sanctum.
- Đăng ký tài khoản Laravel qua giao diện. Người vận hành có quyền shell có thể dùng `php artisan myfcam:grant-admin email` để cấp quyền Admin sau khi xác nhận database đích. Nhân viên và quyền chi tiết dùng bảng quyền của Phase 8. Khởi tạo danh mục quyền bằng `php artisan db:seed --class=PermissionSeeder`.
- Google dùng OAuth redirect/callback trên Laravel. Cấu hình ba biến `GOOGLE_*` trong backend và đăng ký đúng callback. Cấu hình mail thực tế để gửi liên kết đặt lại mật khẩu. Nếu một email đã đăng ký bằng mật khẩu, callback Google giữ nguyên tài khoản đó và yêu cầu đăng nhập bằng mật khẩu.
- Cloudflare R2 dùng hai bucket public/private, vùng `auto` và khóa chỉ nằm ở backend. Điền các biến `R2_*` trong `backend/.env`. Public bucket phục vụ ảnh sản phẩm và khung Photo Booth qua `R2_PUBLIC_URL`. Ảnh chứng từ và tệp phần mềm dùng bucket private và URL ký có hạn 5 phút. Thử cả upload lẫn download trên bucket trước khi đưa lên production.
- Laravel là backend duy nhất của ứng dụng. Danh mục cửa hàng, giỏ theo tài khoản, đơn hàng và hồ sơ lấy từ database của Laravel. Các cột ID sản phẩm cũ được giữ để URL sản phẩm có dữ liệu ánh xạ tiếp tục hoạt động.

## Nghiệp vụ

### Bán hàng và kho

- Sản phẩm bán lẻ dùng tồn kho theo số lượng. Thiết bị cho thuê có mã serial riêng. Khi một thiết bị vừa bán vừa cho thuê, giao dịch bán chỉ giữ serial chưa bán, chưa bảo trì và chưa có lịch thuê hiệu lực.
- Checkout khóa giỏ và các sản phẩm theo thứ tự ID. Backend giữ kho khi tạo đơn và lưu snapshot giá/tên. Mỗi yêu cầu tạo đơn cần `Idempotency-Key` dạng UUID. Hủy đơn trước khi giao hoàn lại kho. Đơn đang giao chỉ hoàn tất sau khi thanh toán đã được ghi nhận.
- `ORDER_PENDING_HOLD_MINUTES=0` giữ hàng đến khi operator xử lý. Với giá trị lớn hơn 0, Laravel scheduler chạy lệnh `myfcam:expire-order-holds` để hủy đơn chờ xác nhận, chưa trả tiền và đã hết hạn. Đơn đã gửi minh chứng chờ kiểm tra cần được xử lý thủ công.
- Chuyển khoản chỉ hiển thị nếu có đủ tên ngân hàng, số tài khoản và chủ tài khoản từ Cài đặt Admin hoặc `PAYMENT_BANK_*`. Hệ thống dùng mã đơn làm nội dung chuyển khoản. Upload minh chứng đưa thanh toán sang trạng thái chờ kiểm tra. Người có quyền thanh toán phải xác nhận sau khi đối chiếu số tiền thực tế. COD được ghi nhận lúc đơn đang giao. Phí vận chuyển hiện bằng 0 theo luồng checkout trước đó.

### Cho thuê

- Hệ thống tính ngày thuê theo mỗi 24 giờ, làm tròn lên. Mỗi đơn giữ một thiết bị theo khoảng thời gian `[nhận, trả)`, chốt serial trong transaction. Thời hạn giữ chỗ, số ngày tối đa và phí trả muộn mỗi ngày lấy từ `RENTAL_*`.
- Nhân viên xác nhận, chuẩn bị, bàn giao và nhận lại thiết bị theo trình tự. Đơn có lịch hiệu lực chặn việc bán hoặc bảo trì serial. Tiền thuê được ghi nhận riêng với cọc đã thu, cọc đã hoàn và phụ phí. Dashboard chỉ ghi nhận tiền thuê sau khi người có quyền xác nhận đã thu.

### Phần mềm và bản quyền

- Hỗ trợ gói miễn phí, dùng thử, mua một lần, theo tháng và theo năm. Dùng thử chỉ cấp một lần cho mỗi gói. Gói có kỳ hạn lưu ngày hết hạn trên license. Giao dịch chuyển khoản đã xác nhận gia hạn từ ngày hết hạn hiện tại nếu còn hiệu lực, hoặc từ ngày xác nhận nếu đã hết hạn.
- Bản cài đặt trên R2 luôn private. Endpoint tải chỉ cấp URL nếu bản phát hành cho tải miễn phí hoặc tài khoản có license còn hiệu lực. Backend ghi lịch sử phát URL. Mã bản quyền hiển thị một lần cho chủ tài khoản và lưu dưới dạng SHA-256. API kiểm tra mã áp dụng rate limit, chặn license hết hạn/thu hồi và giới hạn số thiết bị.
- Gói tháng và năm mặc định 30 và 365 ngày, có thể ghi đè khi cấu hình gói. Gia hạn chuyển khoản cần xác nhận từng giao dịch. Việc tích hợp phần mềm desktop cần bên ứng dụng gọi API xác minh bản quyền.

Xem [hợp đồng API](API.md), [kiến trúc](ARCHITECTURE.md) và [tiến độ kiểm thử](PROGRESS.md).
