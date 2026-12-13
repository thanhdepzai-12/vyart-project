# Kho ảnh R2 cho MYFCam Photo Booth Desktop

Sau khi thanh toán và kích hoạt bản quyền Photo Booth Desktop, app dùng thiết bị đã kích hoạt để lưu ảnh ghép vào bucket riêng `myfcam-desktop-photos`. API hỗ trợ mã sản phẩm `myfcam-photobooth-desktop` và mã cũ `photobooth-pro`. Mỗi tài khoản có prefix `desktop/photos/{user_id}/{YYYY-MM-DD}/`. R2 hiển thị prefix khi ảnh đầu tiên được lưu. Các máy dùng bản quyền thuộc cùng tài khoản sẽ thấy cùng kho ảnh.

- Tất cả ảnh mới do nút **Lưu ảnh lên kho riêng & tạo mã QR** gửi qua Laravel. App giữ bản xem trước trong phiên chụp và hiển thị lỗi để người dùng thử lại khi mạng gián đoạn.
- PHP xử lý tệp upload tối đa 15 MB và MySQL giữ `object_key`, ngày lưu và số byte. Mỗi yêu cầu thử lại dùng cùng mã upload cho cùng ảnh.
- Từ v3.0.0, mã QR mở trang **Ảnh của bạn** trên Laravel. Khách xem ảnh ghép rồi bấm **Lưu ảnh**. Trình duyệt hỗ trợ chia sẻ tệp mở bảng chia sẻ của thiết bị. Trang cũng có hướng dẫn nhấn giữ ảnh và dùng liên kết tải khi trình duyệt thiếu hỗ trợ chia sẻ tệp.
- Trang nhận ảnh và các liên kết ảnh đều có chữ ký cho đúng một ảnh, cùng hết hạn sau 5 phút. Truy cập API kho ảnh luôn kiểm tra trạng thái thanh toán, hạn bản quyền, thiết bị kích hoạt và quyền sở hữu.
- Ảnh đã lưu từ bản cũ có thể mở từ **Cài đặt → Thư mục ảnh cũ trên máy**. Bộ khung đồng bộ và khung tự tạo vẫn dùng thư mục cục bộ để ghép ảnh.

## Cấu hình máy chủ Laravel

1. Giữ bucket ảnh desktop ở trạng thái riêng tư. Tạo thông tin xác thực S3 loại **Object Read & Write**, giới hạn riêng cho bucket `myfcam-desktop-photos`. [Tài liệu khóa S3 của Cloudflare R2](https://developers.cloudflare.com/r2/api/tokens/)
2. Điền vào `backend/.env` ở local hoặc Variables của service Laravel khi triển khai. Khóa S3 thuộc môi trường server.

   ```dotenv
   R2_DESKTOP_BUCKET=myfcam-desktop-photos
   R2_DESKTOP_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   R2_DESKTOP_ACCESS_KEY_ID=
   R2_DESKTOP_SECRET_ACCESS_KEY=
   ```

3. Chạy `php artisan migrate`. Nếu máy chủ đã cache config, chạy `php artisan config:cache` lại. Đặt giới hạn body HTTP và `post_max_size` lớn hơn mức upload, ví dụ `20M`. PHP `upload_max_filesize` cần ít nhất `15M`.
4. Triển khai mã Laravel cùng bản v3 và đặt `APP_URL` thành địa chỉ HTTPS công khai của máy chủ Laravel. Trong app desktop, đặt **Địa chỉ API** ở màn hình kích hoạt hoặc Cài đặt thành cùng địa chỉ với hậu tố `/api/v1`. Đây là địa chỉ điện thoại sẽ mở khi quét mã. App hỗ trợ HTTP loopback để kiểm tra local, với nút mở trang nhận ảnh trên chính máy đó.

## Kho ảnh thử trên localhost

Đặt `DESKTOP_PHOTO_LOCAL_ENABLED=true` khi chạy Laravel local và giữ địa chỉ API trong app là `http://localhost:8000/api/v1`. Kho thử nhận mã của gói dùng thử còn hạn sau khi thiết bị đã kích hoạt. Ảnh thử nằm trong storage riêng của Laravel dưới `desktop/photo-tests/{user_id}/` và xem hoặc tải trong mục Quản trị của app. Đặt biến về `false` khi chuyển sang kho R2. Kho thử dùng liên kết nội bộ trên máy đang chạy Laravel.

## API

App gửi mã bản quyền trong `Authorization: Bearer …` và định danh máy trong `X-MYFCam-Device`. Máy chủ lấy tài khoản từ bản quyền và tự tạo đường dẫn lưu.

| API | Hành vi |
| --- | --- |
| `POST /api/v1/desktop/photos` | Nhận multipart `photo` và `upload_id`, lưu ảnh và trả `url` tải trực tiếp cùng `share_url` cho mã QR |
| `GET /api/v1/desktop/photos?date=YYYY-MM-DD&page=1` | Liệt kê ảnh của tài khoản, tối đa 24 ảnh mỗi trang |
| `GET /api/v1/desktop/photos/{id}/download` | Tạo liên kết tải mới sau khi kiểm tra người sở hữu |
| `DELETE /api/v1/desktop/photos/{id}` | Xóa ảnh của tài khoản khỏi R2 và thư viện |
