# MYFCam Photo Booth v4 (Windows)

Ứng dụng Windows 10/11 (64-bit) hiển thị luồng dành cho khách và kết nối với máy chủ Photo Booth qua mạng nội bộ.

## Thiết lập buồng chụp

1. Trên web, mở `/admins?section=machines`, đăng nhập PIN quản trị và đăng ký một buồng. Chọn **Cấp access token** để lấy token riêng cho buồng.
2. Trong app Windows, nhập địa chỉ máy chủ và access token vừa cấp. Dùng `http://localhost:5180` nếu app chạy ngay trên máy chủ, hoặc địa chỉ Wi-Fi của máy chủ nếu app chạy trên thiết bị khác.
3. Trên web, bấm nút mắt cạnh buồng để lấy mã ghép nối 6 số rồi nhập mã đó trong app. Thông tin ghép nối được lưu trên máy Windows.
4. Khách chọn gói, nhận QR thanh toán và chụp ảnh sau khi phiên được mở. Nhân viên có thể xác nhận thanh toán tiền mặt trên web. QR thanh toán trong bản localhost dùng dữ liệu mô phỏng.

Quản trị, mã nhân viên, gói chụp và phiên đều được điều khiển trên web. Để chuyển buồng sang một máy khác, dùng **Ghép máy mới** khi buồng trống, rồi cấp token và mã ghép nối mới.

## Chạy thử trên máy local
```powershell
npm install
npm run preview:lan
```

Chạy `npm run dev` trong cửa sổ PowerShell thứ hai để mở app khi phát triển. Bản thử yêu cầu PHP 8.4 cho backend web.

## Chạy trên hosting

- Trên `vyart.site`, ứng dụng cPanel dùng Node.js 22 tại `https://vyart.site/__booth` với `basePath` là `/__booth` trong `config.json`. App Windows dùng `https://vyart.site` trong ô **Địa chỉ máy chủ**. Tài khoản mở trang quản trị qua **Hồ sơ → Quản trị Photo Booth**.
- `myfcam-cpanel-photobooth-node.zip` chứa ứng dụng Node.js 22, tệp khởi động `app.cjs` và giao diện đã build. Giải nén vào thư mục ứng dụng riêng nằm ngoài document root của tên miền. Chạy `npm ci --omit=dev` trong môi trường Node của ứng dụng. Đặt origin Photo Booth và origin Laravel trong `config.json` trước khi khởi động.
- `myfcam-cpanel-photobooth-api.zip` chứa các tệp cập nhật theo đường dẫn tương đối với gốc Laravel. Sau khi cập nhật, làm mới cache route nếu môi trường đang dùng route cache. `myfcam-cpanel-photobooth-web.zip` chứa `index.html` và `assets/` cho web MYFCam, build với origin Photo Booth `https://booth.vyart.site`.
- Kiểm tra `/up` trên máy chủ Node và đăng nhập MYFCam để thử **Hồ sơ → Quản trị Photo Booth**. Khi app Windows hỏi địa chỉ máy chủ, dùng origin Photo Booth, ví dụ `https://booth.vyart.site`. Thư mục `data/` trong ứng dụng Node lưu trạng thái và ảnh của các cửa hàng. Giữ thư mục này khi cập nhật ứng dụng.

## Ảnh và mã tải

Bản localhost lưu ảnh trên máy chủ nội bộ. Khách dùng QR nhận ảnh trong phiên, quản trị viên dùng **Kho ảnh** trên web.

## Đóng gói file cài đặt Windows `.exe`
```powershell
npm run dist:win
```
File cài đặt sẽ nằm trong thư mục `release/`.
