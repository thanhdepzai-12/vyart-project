# Thanh toán SePay trên MYFCam

## Tài khoản nhận tiền

- **Đơn nền tảng** dùng tài khoản SePay của quản trị viên MYFCam. Đơn hàng đổi trạng thái thanh toán, còn đơn phần mềm được cấp bản quyền và mã kích hoạt qua hệ thống bản quyền hiện có. Các gói theo kỳ gia hạn gói đã mua. Cửa hàng Photo Booth được mở khi người mua kích hoạt ứng dụng bằng bản quyền hợp lệ.
- Checkout chỉ tạo QR mới khi kết nối SePay nền tảng đã bật. Khi chưa bật, khách vẫn có thể chọn COD cho đơn hàng vật lý và đăng ký phần mềm miễn phí. Đơn chuyển khoản cũ không có mã SePay được giữ để đối soát, không phát lại thông tin chuyển khoản.
- **Đơn tại Photo Booth** dùng tài khoản SePay của chính chủ cửa hàng. Các máy trong cùng một cửa hàng có thể dùng chung kết nối. Khi đơn khớp, máy đó được mở phiên chụp. Mỗi chủ xem được giao dịch thuộc cửa hàng của mình.

Hai luồng hiện dùng màn mua hàng và màn chọn gói chụp riêng. Cơ chế thông báo của chủ chỉ mở phiên chụp đã tạo ở cửa hàng đó. Các quyền và giới hạn thiết bị vẫn do hệ thống bản quyền kiểm tra.

## Kết nối lần đầu

1. Đăng nhập hoặc tạo tài khoản riêng tại [SePay](https://my.sepay.vn/) và [liên kết ngân hàng](https://developer.sepay.vn/vi/sepay-webhooks/tai-khoan-ngan-hang). Quản trị viên thiết lập tại `/admin?view=sepay`. Chủ booth mở **Cài đặt thanh toán** tại `/profile?tab=photobooth&payments=sepay` hoặc từ mục QR thanh toán trong trang quản trị booth.
2. Chọn ngân hàng, nhập số tài khoản chính và người nhận. Nếu dùng VA, chọn loại **VA có số tài khoản riêng** hoặc **VA theo nội dung chuyển khoản (TKP)** rồi nhập số VA hay mã TKP. Đối chiếu cả các số 0 ở đầu. Một số loại tài khoản buộc dùng VA, tùy ngân hàng và cách liên kết. Tên người nhận hiển thị theo khai báo. [Ngân hàng hỗ trợ webhook](https://developer.sepay.vn/vi/sepay-webhooks/tai-khoan-ngan-hang)
3. Nếu email chưa xác minh, chọn **Gửi mã xác minh** trong phần cài đặt và nhập mã 6 số gửi đến tài khoản đang đăng nhập. Mã xác minh email có hiệu lực 10 phút. Khi khai báo tài khoản nhận tiền, nhập mật khẩu hiện tại để nhận mã phê duyệt cấu hình riêng. Mã phê duyệt có hiệu lực 5 phút. Mỗi mã có tối đa 5 lần thử và có thể gửi lại sau 60 giây.
4. Sao chép hai cặp URL và khóa khi chúng xuất hiện. Trong **Tích hợp → Webhooks** của SePay, tạo webhook ở đúng tài khoản hoặc VA, chọn tiền vào, JSON, HMAC-SHA256 và gửi lại khi lỗi. Tạo mẫu mã cố định với tiền tố `MFC` và cả hai giới hạn hậu tố bằng 12 ký tự, rồi lọc webhook theo tiền tố và bỏ qua giao dịch không có mã. Kiểm tra các mẫu đang dùng chung trước khi thêm hoặc sửa. [Hướng dẫn tạo webhook](https://developer.sepay.vn/vi/sepay-webhooks/tao-webhook) · [Hướng dẫn cấu hình mã](https://developer.sepay.vn/vi/sepay-webhooks/cau-hinh-ma-thanh-toan)
5. Dán URL và khóa **thử**, sau đó bấm **Gửi thử** từ SePay. Chờ MYFCam báo đã nhận. Kết quả này xác nhận đường truyền và chữ ký của thông báo thử. Giao dịch thử chỉ ghi thời điểm kiểm tra.
6. Đổi cấu hình bên SePay sang URL và khóa **nhận đơn**. Kiểm tra lại tài khoản, xác nhận ô chọn trên MYFCam rồi bật nhận thanh toán. Trong **Kiểm tra bằng giao dịch ngân hàng**, tạo một mã riêng và tự chuyển 10.000 ₫ để kiểm tra số tài khoản, QR và bộ lọc trước khi nhận tiền khách. Đây là khoản chuyển thật vào tài khoản đã khai báo. MYFCam hiển thị riêng trong đối soát và không tính vào doanh thu hay cấp quyền.

Khóa HMAC dùng để xác thực thông báo SePay gửi. MYFCam sinh và lưu mã hóa khóa cho từng kết nối. Tài khoản đã tạo cấu hình có thể chọn **Xem khóa HMAC** và nhập mật khẩu hiện tại để xem lại. Mỗi lần xem được ghi trong nhật ký quản trị. [Định dạng HMAC của SePay](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc)

## Đổi ngân hàng, thay khóa và xử lý sai lệch

- Tạo kết nối mới rồi làm lại OTP, gửi thử và bật. Đơn đã mở giữ nguyên số tiền, mã và tài khoản nhận. Giữ webhook cũ bên SePay trong thời gian đối soát các đơn còn chờ. Kết nối mới phục vụ đơn tạo sau khi bật.
- **Tạm dừng** chặn đơn chuyển khoản mới trên kết nối. Thông báo cho đơn cũ vẫn được xử lý. **Thu hồi khóa** chặn cả thông báo đã ký bằng khóa cũ trên MYFCam. Thu hồi sớm nếu khóa bị lộ và đối soát các đơn còn lại trên SePay hoặc ngân hàng. Chủ tự tắt webhook bên SePay.
- Mục **Đối soát thanh toán** hiển thị đơn chờ, hết hạn, khoản chuyển lặp, sai số tiền và các trường hợp cần kiểm tra. Website chỉ tự ghi nhận cho đúng mã, đúng tài khoản/VA, đúng số tiền và đúng thời hạn. Mỗi khoản chuyển có ID riêng. Một thông báo gửi lại không được tính thành khoản chuyển mới.
- Đối với chuyển khoản thiếu mã hoặc sai mã, kiểm tra trong SePay hoặc ngân hàng. Bộ lọc của SePay có thể đã bỏ qua giao dịch. Chỉ phát lại webhook khi SePay có bản ghi gửi phù hợp. Hủy đơn và đánh dấu cần đối soát không thực hiện hoàn tiền. Luồng SePay không cấp quyền theo ảnh biên lai.

## Triển khai

1. Sao lưu cơ sở dữ liệu. Chạy `php artisan migrate --force` trên ứng dụng Laravel. Giữ nguyên `APP_KEY` đang cấp cho hệ thống để giải mã khóa đã lưu. Đặt `APP_URL` là HTTPS công khai, cấu hình mail thật và đồng bộ giờ máy chủ.
2. Trong Laravel, đặt `SEPAY_ENABLED=true` và `SEPAY_MODE=live` khi sẵn sàng cấu hình tài khoản thật. Dùng `SEPAY_MODE=test` trên môi trường riêng để thử cài đặt, vì chế độ đó không tạo hoặc ghi nhận đơn thu tiền. Cài đặt `SEPAY_WEBHOOK_IPS` khi đã xác minh danh sách với SePay và thiết lập proxy tin cậy. Chạy lại `php artisan config:cache` sau khi cập nhật môi trường. Đặt `APP_DEBUG=false` trên máy chủ công khai. Tắt ghi body và header xác thực của các endpoint SePay ở proxy, APM và trình theo dõi lỗi. Dùng mailer gửi thư thực tế để OTP đến đúng hộp thư.
3. Cấu hình cron Laravel chạy `php artisan schedule:run` mỗi phút để xử lý đơn phần mềm đã nhận tiền. Khi cần xác nhận cron đang hoạt động, chạy `php artisan schedule:list`. Có thể chạy `php artisan myfcam:sepay-fulfill` để xử lý một lượt khi bảo trì. Đơn đã nhận tiền được giữ lại nếu cấp quyền lỗi và tự thử lại. Đơn vượt quá số lần thử chuyển sang đối soát.
4. Với Node `/__booth`, đặt `SEPAY_ENABLED=true` và cùng giá trị `SEPAY_BOOTH_BRIDGE_SECRET` trên Laravel và Node. Giá trị này là khóa nội bộ được tạo riêng (tối thiểu 32 ký tự), tách khỏi khóa SePay. Build ứng dụng Photo Booth bằng `npm run build` trong `outputs/myfcam-photobooth-desktop`. Cập nhật `hosting/app.cjs` thành `app.cjs` của app Node, `preview/server.cjs` và frontend trong `dist` vào thư mục `public` của app Node hiện có. Giữ các dependency và `config.json` hiện có, đặc biệt thư mục `data` có dữ liệu booth và khóa mã hóa. Khởi động lại Node, kiểm tra `/__booth/up` và mở QR qua một máy ghép nối thử. Các tệp nguồn Photo Booth thay đổi trong repo là phần cập nhật cho ứng dụng desktop/hosting hiện có.
5. Build và phát hành SPA cửa hàng với `VITE_PHOTOBOOTH_SERVER_URL` hiện có. Kiểm tra giao diện cấu hình ở desktop và điện thoại. Bản cài Windows đã phát hành cần được build/phát hành lại để cập nhật màn hình QR mới trên máy.

## Dữ liệu và giới hạn

Website lưu bản chụp tài khoản nhận của đơn, số tiền, mã đơn, phiên bản kết nối và thông tin lọc của khoản chuyển khớp đơn gồm ID, thời điểm, số tiền, trạng thái và mã tham chiếu hợp lệ. Khi tải ảnh QR, trình duyệt gửi ngân hàng, số tài khoản nhận, số tiền và nội dung tương ứng đến dịch vụ ảnh VietQR. Payload gốc, số dư và mô tả chuyển khoản không được ghi vào lịch sử. Giải pháp không thu thập thông tin đăng nhập hoặc API Token của SePay. Đối soát tự động dựa vào webhook, gửi lại từ SePay và thử lại nội bộ. Website không truy vấn lịch sử/số dư ngân hàng, xác minh quyền sở hữu tài khoản hoặc báo trạng thái trực tuyến của ngân hàng.

[Hợp đồng dữ liệu webhook](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook) · [Cấu trúc mã QR chuyển khoản](https://developer.sepay.vn/vi/tien-ich-khac/tao-qr-code)

## Gửi email sau khi thanh toán qua Resend

Sau khi đơn mua hàng chuyển sang **Đã thanh toán**, MYFCam gửi email cảm ơn và biên nhận có mã đơn, từng sản phẩm, số lượng và tổng tiền. Khi đơn phần mềm Photo Booth được cấp bản quyền, người mua nhận email có mã access, hạn dùng và hướng dẫn cài đặt. Email đi đến địa chỉ của tài khoản mua hàng. Email OTP tiếp tục dùng mailer cấu hình riêng của Laravel. Biên nhận qua email phù hợp cho thông tin giao dịch của cửa hàng. Việc xuất hóa đơn thuế là nghiệp vụ riêng.

1. Thêm và xác minh một tên miền gửi trong Resend. Có thể dùng tên miền phụ `mail.vyart.site` với địa chỉ gửi `donhang@mail.vyart.site`. Thêm các bản ghi DNS mà Resend cấp, sau đó kiểm tra tên miền ở trạng thái **Verified**. [Xác minh tên miền gửi](https://resend.com/docs/dashboard/domains/introduction)
2. Tạo API key có quyền gửi trên tên miền này và đặt trong `backend/.env` trên cPanel. `FRONTEND_URL` phải là địa chỉ website để nút mở đơn và phần mềm trỏ đúng trang.

   ```dotenv
   RESEND_API_KEY=
   RESEND_FROM_ADDRESS=donhang@mail.vyart.site
   RESEND_FROM_NAME="VYART"
   RESEND_ORDER_TEMPLATE=invoice-paid
   RESEND_SOFTWARE_TEMPLATE=payment-confirmation
   FRONTEND_URL=https://vyart.site
   ```

3. Chạy `php artisan migrate --force` và `php artisan config:cache`. Cron `php artisan schedule:run` chạy mỗi phút sẽ gửi thư trong hàng chờ. Lệnh `php artisan myfcam:purchase-emails` xử lý một lượt gửi đang đến hạn. Khi kiểm tra trên cPanel, dùng môi trường hoặc tài khoản thử vì lệnh gửi tất cả thư đến hạn trong cơ sở dữ liệu đang cấu hình.
4. Dùng một đơn thử để xác nhận Resend nhận email và xem trạng thái giao thư trong Resend. `sent_at` và `provider_id` trong `purchase_emails` xác nhận Resend đã nhận yêu cầu. Trạng thái vào hộp thư cần kiểm tra ở Resend hoặc hộp thư người nhận.

Thư được đưa vào hàng chờ cùng giao dịch ghi nhận thanh toán. Khi gửi thất bại tạm thời, hệ thống thử lại với cùng khóa chống gửi trùng. Nội dung thư chờ được mã hóa, sau đó xóa khi Resend chấp nhận hoặc hết lượt thử. Giữ riêng cấu hình API key và tránh ghi body gửi Resend trong công cụ theo dõi HTTP. [Chống gửi trùng của Resend](https://resend.com/docs/dashboard/emails/idempotency-keys)

### Hai mẫu giao dịch trên Resend

| Loại thư | Alias mặc định trong file mẫu | Biến kiểu String |
| --- | --- | --- |
| Biên nhận đơn hàng | `invoice-paid` | `ORDER_CODE`, `AMOUNT`, `CUSTOMER_NAME`, `PRODUCT_NAME`, `QUANTITY`, `CUSTOMER_PHONE`, `PAYMENT_METHOD`, `PAID_AT` |
| Cấp mã access phần mềm | `payment-confirmation` | `ORDER_CODE`, `AMOUNT`, `CUSTOMER_NAME`, `SOFTWARE_NAME`, `PLAN_NAME`, `DEVICE_LIMIT`, `EXPIRES_AT`, `ACCESS_KEY` |

Khai báo các biến trong Resend theo đúng tên và Publish mẫu trước khi bật alias đặt trong `.env`. Biến `PRODUCT_NAME` tóm tắt tên và số lượng theo từng sản phẩm, còn `QUANTITY` là tổng số lượng. Mã access chỉ gửi sau khi bản quyền đã được cấp. Nếu để alias trống, hệ thống tiếp tục dùng mẫu HTML của Laravel cho loại thư tương ứng. Payload đã thử gửi giữ nguyên template và dữ liệu khi thử lại. [Cách gửi bằng template](https://resend.com/docs/api-reference/emails/send-email) · [Cách khai báo biến](https://resend.com/docs/dashboard/templates/template-variables)
