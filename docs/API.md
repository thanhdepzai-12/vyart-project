# API Laravel MYFCam

[OpenAPI 3.1](openapi.json) dành cho các route chính của Phase 2–6.

Các endpoint sử dụng prefix `/api/v1`. Phản hồi tài nguyên gồm `success`, `message`, `data` và `links`/`meta` khi phân trang. Validation trả `422` và `errors` theo trường. API bảo vệ yêu cầu cookie phiên Sanctum hoặc web session theo từng route. Ảnh và file gửi bằng multipart.

## Xác thực

| Phương thức | Endpoint                                         | Hành vi                                        |
| ----------- | ------------------------------------------------ | ---------------------------------------------- |
| GET         | `/sanctum/csrf-cookie` (ngoài prefix)            | Lấy cookie CSRF trước khi gửi mutation.        |
| POST        | `/auth/register`, `/auth/login`, `/auth/logout`  | Đăng ký, đăng nhập, đăng xuất phiên web.       |
| GET         | `/auth/google/redirect`, `/auth/google/callback` | OAuth state được kiểm tra trên backend.        |
| POST        | `/auth/forgot-password`, `/auth/reset-password`  | Gửi liên kết và đặt lại mật khẩu.              |
| PUT         | `/auth/password`                                 | Đổi mật khẩu bằng mật khẩu hiện tại.           |
| GET, PATCH  | `/profile`                                       | Xem hồ sơ và sửa tên tài khoản đang đăng nhập. |

## Danh mục và kho

| Phương thức        | Endpoint                                                      | Hành vi                                                                                                      |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| GET                | `/products`, `/products/{idOrSlug}`, `/categories`, `/brands` | Danh mục công khai. Danh sách sản phẩm có lọc theo tên/SKU, danh mục, thương hiệu, loại bán/thuê và sắp xếp. |
| POST               | `/admin/products`, `/admin/products/{id}/images` | Tạo sản phẩm và tải ảnh sản phẩm. Tệp `image` dạng multipart sẽ được lưu thành hai bản WebP. API dùng `img` cho danh sách và `detail_img` cho ảnh lớn. |
| GET                | `/products/{id}/reviews?page=1` | Đánh giá công khai có phân trang. `meta.summary` chứa điểm trung bình, tổng số lượt và số lượt theo từng mức sao. `meta.my_review` chứa đánh giá của tài khoản đang đăng nhập nếu có. |
| PUT                | `/products/{id}/reviews` | Tài khoản đang đăng nhập tạo hoặc sửa đánh giá của mình với `rating` từ 1 đến 5 và `comment` tối đa 1.500 ký tự. |
| GET, POST          | `/admin/products`                                             | Danh sách quản trị và tạo sản phẩm.                                                                          |
| GET, PATCH, DELETE | `/admin/products/{id}`                                        | Xem, sửa, lưu trữ sản phẩm.                                                                                  |
| POST               | `/admin/products/{id}/images`                                 | Tải ảnh, tùy chọn ảnh đại diện.                                                                              |
| GET, POST          | `/admin/products/{id}/stock`, `/admin/products/{id}/units`    | Lịch sử/điều chỉnh kho và thiết bị theo mã serial.                                                           |
| PATCH              | `/admin/products/{product}/units/{unit}/maintenance`          | Cập nhật bảo trì sau khi kiểm tra lịch.                                                                      |

Danh mục và thương hiệu admin dùng route `/admin/catalog/{categories|brands}` của Phase 8.

## Bán hàng và thanh toán

| Phương thức | Endpoint                                                                                 | Hành vi                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET, PUT    | `/cart`                                                                                  | Đọc và lưu giỏ của tài khoản.                                                                                            |
| POST        | `/cart/merge`                                                                            | Ghép giỏ thiết bị với giỏ của tài khoản, lấy số lượng lớn hơn cho mỗi sản phẩm.                                          |
| GET, POST   | `/orders`                                                                                | Lịch sử và checkout. POST yêu cầu `Idempotency-Key` dạng UUID, danh sách ID/số lượng/giá kỳ vọng và thông tin giao hàng. |
| GET, POST   | `/orders/{id}`, `/orders/{id}/cancel`                                                    | Xem/hủy đơn của chính tài khoản.                                                                                         |
| GET, POST   | `/payments/options`, `/orders/{id}/payment`, `/orders/{id}/payment/proofs`               | Phương thức, hướng dẫn ngân hàng và gửi minh chứng riêng tư.                                                             |
| GET, POST   | `/admin/orders`                                                                          | Lọc đơn và tạo đơn hộ khách, POST cũng cần `Idempotency-Key`.                                                            |
| PATCH       | `/admin/orders/{id}/status`, `/admin/orders/{id}/delivery`, `/admin/orders/{id}/payment` | Xử lý giao hàng và thanh toán theo quyền.                                                                                |
| GET         | `/admin/orders/{id}/payment/proofs/{proof}`                                              | URL ký cho minh chứng, giới hạn quyền kiểm tra thanh toán.                                                               |

## Cho thuê và phần mềm

| Phương thức      | Endpoint                                                                                              | Hành vi                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| GET              | `/rentals`                                                                                            | Lịch sử các đơn thuê đã có của tài khoản.                  |
| POST             | `/rentals/{id}/cancel`                                                                                | Hủy lịch chờ xác nhận của chính người dùng.                 |
| GET, PATCH, POST | `/admin/rentals`, `/admin/rentals/{id}/status`, `/admin/rentals/{id}/payment`                         | Vận hành lịch thuê, ghi nhận tiền thuê riêng với cọc.       |
| GET              | `/software`, `/downloads/software/{id}`                                                               | Danh mục phần mềm và URL tải có kiểm tra quyền.             |
| GET, POST        | `/software/purchases`                                                                                 | Lịch sử và tạo giao dịch/gói dùng thử.                      |
| GET              | `/software/purchases/{id}/payment`, `/licenses`                                                       | Hướng dẫn chuyển khoản và bản quyền cá nhân.                |
| POST             | `/licenses/{id}/key`, `/licenses/verify`                                                              | Lấy mã một lần và kiểm tra cặp mã/thiết bị.                 |
| GET, POST, PATCH | `/admin/software`, `/admin/software/{id}`                                                             | Quản lý sản phẩm phần mềm.                                  |
| POST             | `/admin/software/{id}/cover`                                                                          | Tải ảnh bìa public.                                         |
| PUT, POST, PATCH | `/admin/software/{id}/plans`, `/admin/software/{id}/releases`, `/admin/software/releases/{id}/status` | Cấu hình gói, upload tệp private và phát hành.              |
| GET, POST        | `/admin/software/purchases`, `/admin/software/purchases/{id}/verify`                                  | Xem và xác nhận thanh toán theo quyền.                      |
| GET, POST        | `/admin/licenses`, `/admin/licenses/{id}/revoke`                                                      | Quản lý và thu hồi bản quyền.                               |

Các API Phase 7 và 8 được mô tả ở [Photo Booth](PHOTOBOOTH.md) và [Dashboard](ADMIN_DASHBOARD.md).
