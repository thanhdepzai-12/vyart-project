# MYFCam Photo Booth v4.0.4 (Windows)

Ứng dụng Windows 10/11 (64-bit) hiển thị luồng dành cho khách và kết nối với máy chủ Photo Booth qua mạng nội bộ.

## Thiết lập buồng chụp

1. Trên web, mở `/admins?section=machines`, đăng nhập PIN quản trị và đăng ký một buồng. Chọn **Cấp access token** để lấy token riêng cho buồng.
2. Trong app Windows, nhập access token vừa cấp. Bộ cài Windows kết nối với VYART. Khi phát triển, ứng dụng kết nối với `http://localhost:5180`. Nếu chạy máy chủ riêng, đặt biến môi trường `PHOTOBOOTH_SERVER_URL` thành origin của máy chủ trước khi mở app để ghép máy.
3. Trên web, bấm nút mắt cạnh buồng để lấy mã ghép nối 6 số rồi nhập mã đó trong app. Thông tin ghép nối được lưu trên máy Windows.
4. Khách chọn gói, nhận QR thanh toán và chụp ảnh sau khi phiên được mở. Nhân viên có thể xác nhận thanh toán tiền mặt trên web. QR thanh toán trong bản localhost dùng dữ liệu mô phỏng.
5. Chọn **Tải PNG và kết thúc phiên** hoặc **Tải JPEG và kết thúc phiên** để lưu ảnh vào thư mục Tải xuống và quay về màn chọn gói. Khách có thể quét mã QR trước khi hoàn tất phiên.

Quản trị, mã nhân viên, gói chụp và phiên đều được điều khiển trên web. Để chuyển buồng sang một máy khác, dùng **Ghép máy mới** khi buồng trống, rồi cấp token và mã ghép nối mới.

## Chạy thử trên máy local
```powershell
npm install
npm run preview:lan
```

Chạy `npm run dev` trong cửa sổ PowerShell thứ hai để mở app khi phát triển. Bản thử yêu cầu PHP 8.4 cho backend web.

## Chạy trên hosting

- Trên `vyart.site`, ứng dụng cPanel dùng Node.js 22 tại `https://vyart.site/__booth` với `basePath` là `/__booth` trong `config.json`. Tài khoản mở trang quản trị qua **Hồ sơ → Quản trị Photo Booth**.
- `myfcam-cpanel-photobooth-node.zip` chứa ứng dụng Node.js 22, tệp khởi động `app.cjs` và giao diện đã build. Giải nén vào thư mục ứng dụng riêng nằm ngoài document root của tên miền. Chạy `npm ci --omit=dev` trong môi trường Node của ứng dụng. Đặt origin Photo Booth và origin Laravel trong `config.json` trước khi khởi động.
- `myfcam-cpanel-photobooth-api.zip` chứa các tệp cập nhật theo đường dẫn tương đối với gốc Laravel. Sau khi cập nhật, làm mới cache route nếu môi trường đang dùng route cache. `myfcam-cpanel-photobooth-web.zip` chứa `index.html` và `assets/` cho web MYFCam, build với origin Photo Booth `https://booth.vyart.site`.
- Kiểm tra `/up` trên máy chủ Node và đăng nhập MYFCam để thử **Hồ sơ → Quản trị Photo Booth**. Thư mục `data/` trong ứng dụng Node lưu trạng thái và ảnh của các cửa hàng. Giữ thư mục này khi cập nhật ứng dụng.

## Ảnh và mã tải

Bản localhost lưu ảnh trên máy chủ nội bộ. Bản hosted chuyển ảnh hoàn chỉnh đến Laravel bằng quyền kho ảnh của bản quyền đang kích hoạt. Laravel lưu bản WebP lossless trong bucket R2 riêng. Kho trên web giữ WebP thu nhỏ để xem danh sách. Nhân viên mở **Kho ảnh in lại** để tải PNG hoặc JPEG từ ảnh gốc đầy đủ độ phân giải.

Khi cập nhật hosting lên v4.0.3, cập nhật API Laravel trước và cài dependency của Node trên môi trường đích để tải đúng `sharp` theo hệ điều hành. Kho R2 cần quyền đọc, ghi và xóa. PHP GD phải có `IMG_WEBP_LOSSLESS`.

## Đóng gói file cài đặt Windows `.exe`
```powershell
npm run dist:win
```
File cài đặt là `release/MYFCam-PhotoBooth-Setup-4.0.4-x64.exe`. Trang tải phần mềm quản lý bản phát hành trên web. App hiện không tự thay phiên bản đang cài.
