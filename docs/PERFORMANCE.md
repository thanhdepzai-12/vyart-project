# Hiệu năng các route MYFCam

Đo ngày 30/11/2026 trên Chrome headless ở kích thước 1440 × 900. Frontend dùng bản build production. Laravel chạy local trên bản sao SQLite của dữ liệu xem thử. Bản sau tối ưu bật PHP OPcache. Vercel, MySQL production, mạng người dùng và thời gian tải ảnh R2 có số đo riêng.

- **Mở trực tiếp** đo từ lúc điều hướng đến khi nội dung đánh dấu hiển thị. Chrome tắt cache HTTP cho mỗi lần mở trực tiếp.
- **Quay lại** đo điều hướng trong cùng phiên SPA sau khi đã mở các mục một lượt. Các phép đo trực tiếp dùng một phiên admin đã xác thực khi kiểm tra nhóm route riêng tư.
- Cột trước tối ưu dùng một lượt đo. Cột sau tối ưu dùng trung vị của ba lượt. Gạch ngang đánh dấu trường hợp quá thời gian chờ. Các số trong bảng tính bằng mili giây.
- Nếu mốc đo là giao diện, các yêu cầu dữ liệu và ảnh có thể hoàn thành sau đó. Riêng Studio, bản trước ghi nhận nút điều khiển khi khung đã tải. Bản sau ghi nhận thanh điều hướng xuất hiện trong lúc tải khung và xin quyền camera.

## Kết quả

- **7/34** kịch bản đạt tối đa 200 ms khi mở trực tiếp. Trung vị của các kịch bản là **668 ms**.
- **30/34** kịch bản đạt tối đa 200 ms khi quay lại. Trung vị của các kịch bản là **15 ms**.
- **10/10** đường dẫn .html chuyển tới route tương ứng. Chrome mobile ở chiều rộng 390 px tải ảnh danh mục WebP.

| Route hoặc trạng thái | Mốc đo | Mở lần đầu trước | Mở lần đầu sau | Quay lại trước | Quay lại sau |
| --- | --- | ---: | ---: | ---: | ---: |
| `/` | Tiêu đề trang chủ | 657 | 198 | 382 | 34 |
| `/products` | Thẻ sản phẩm đầu tiên | 3.192 | 661 | — | 25 |
| `/products?tab=accessories` | Thẻ phụ kiện đầu tiên | 2.151 | 662 | 6.110 | 15 |
| `/product-detail?id=17&type=products` | Tên sản phẩm | 2.132 | 365 | 1.367 | 16 |
| `/photobooth` | Danh sách khung để chọn | 2.447 | 669 | 2.278 | 14 |
| `/photobooth/studio` | Thanh điều hướng Studio | 4.343 | 178 | 1.535 | 20 |
| `/photobooth/result` | Giao diện chính | 447 | 116 | 11 | 19 |
| `/login` | Giao diện chính | 471 | 107 | 12 | 17 |
| `/rentals` | Giao diện chính | 426 | 448 | 12 | 16 |
| `/software` | Giao diện chính | 426 | 158 | 13 | 16 |
| `/about` | Giao diện chính | 2.141 | 166 | 888 | 19 |
| `/success` | Giao diện chính | 416 | 513 | 10 | 19 |
| `/missing-performance-route` | Giao diện chính | 415 | 186 | 9 | 13 |
| `/checkout` | Giao diện chính | 2.346 | 1.205 | 11 | 15 |
| `/profile` | Giao diện chính | 2.108 | 714 | 10 | 15 |
| `/profile/photos` | Danh sách ảnh hoặc trạng thái trống | 3.533 | 957 | 4.841 | 3.505 |
| `/admin` | Số liệu tổng quan | 2.918 | 923 | 728 | 436 |
| `/admin?view=analytics` | Số liệu thống kê | 2.538 | 867 | 10 | 14 |
| `/admin?view=products` | Danh sách máy ảnh | 3.054 | 1.040 | 1.017 | 467 |
| `/admin?view=accessories` | Danh sách phụ kiện | 3.032 | 1.090 | 743 | 432 |
| `/admin?view=catalog` | Giao diện chính | 1.682 | 426 | 12 | 11 |
| `/admin?view=orders` | Giao diện chính | 2.924 | 930 | 10 | 11 |
| `/admin?view=rentals` | Giao diện chính | 1.679 | 683 | 12 | 12 |
| `/admin?view=software` | Giao diện chính | 1.643 | 675 | 9 | 17 |
| `/admin?view=users` | Giao diện chính | 2.158 | 666 | 15 | 13 |
| `/admin?view=staff` | Giao diện chính | 2.923 | 815 | 13 | 11 |
| `/admin?view=photobooth` | Giao diện chính | 2.689 | 833 | 9 | 11 |
| `/admin?view=reports` | Giao diện chính | 2.296 | 630 | 11 | 13 |
| `/admin?view=audit` | Giao diện chính | 2.146 | 734 | 12 | 9 |
| `/admin?view=settings` | Giao diện chính | 2.160 | 669 | 15 | 8 |
| `/admin/photobooth/frames` | Giao diện chính | 2.432 | 595 | 14 | 12 |
| `/admin/photobooth/frames/create` | Giao diện chính | 3.420 | 863 | 16 | 16 |
| `/admin/photobooth/frames/2/edit` | Giao diện chính | 2.303 | 663 | 13 | 12 |
| `/admin/photobooth/categories` | Giao diện chính | 2.144 | 796 | 12 | 11 |

## Thay đổi ảnh hưởng đến thời gian tải

- Bản build chỉ tải mã của route và mục quản trị cần dùng. Các liên kết tải trước mã và dữ liệu công khai khi rê chuột hoặc focus. Khi đổi route, yêu cầu đọc riêng tư từ màn hình cũ được hủy ở những màn hình dùng chung hook tải dữ liệu và thư viện ảnh.
- Danh mục, chi tiết sản phẩm và khung Photo Booth dùng bộ nhớ đệm ngắn trong phiên trang, gộp các yêu cầu đồng thời. Dữ liệu riêng tư vẫn lấy từ API sau khi xác nhận phiên.
- 13 ảnh thẻ danh mục giảm từ 26,9 MB ảnh gốc xuống khoảng 143 KB WebP. Chi tiết dùng ảnh WebP kích thước lớn hơn. Font icon được phục vụ cùng frontend. Ảnh ngoài vùng nhìn ban đầu, mô hình 3D và mã xuất Excel tải theo nhu cầu.
- Laravel local dùng [script bật OPcache](../backend/scripts/serve-local.ps1). Các trang cần xác nhận phiên, tải số liệu quản trị hoặc truy vấn thư viện ảnh vẫn có thời gian chờ API.
