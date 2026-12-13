# Kiến trúc backend MYFCam

Tài liệu này là quy ước chung cho mọi người và AI làm backend MYFCam. Đọc file này cùng `AGENTS.md`, Master Prompt và `docs/PROGRESS.md` nếu đã có. Khi thấy quy ước trong code khác tài liệu, kiểm tra phần việc đang mở trước khi tạo cấu trúc thứ hai.

## Luồng xử lý bắt buộc

```text
React → Route /api/v1 → Middleware / Form Request → Controller
Controller → Service → Repository → Eloquent Model → MySQL
MySQL → Repository trả Model → Service → Controller → API Resource → JSON → React
```

Controller chỉ điều phối yêu cầu HTTP. Mỗi action nhận đầu vào đã kiểm tra, gọi **một phương thức Service** tương ứng với use case và chuyển kết quả qua **API Resource**. API Resource là lớp View của Laravel API, còn React dựng giao diện từ JSON. Endpoint tải tệp, OAuth redirect và phản hồi `204 No Content` dùng định dạng HTTP phù hợp với hợp đồng endpoint. [Laravel API Resources](https://laravel.com/docs/13.x/eloquent-resources)

## Trách nhiệm từng lớp

| Lớp                     | Trách nhiệm                                                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Routes / Middleware** | Gắn URL với action, áp dụng Sanctum, quyền truy cập theo nhóm và rate limit phù hợp. Khai báo nhóm `v1` dưới prefix `/api` của Laravel để tạo `/api/v1`.                                                                                               |
| **Form Request**        | Kiểm tra trường đầu vào, định dạng, kiểu dữ liệu, giới hạn tệp và tham số lọc/sắp xếp. Chuyển tham số đã xác thực cho Controller.                                                                                                                      |
| **Controller**          | Nhận ID, user và đầu vào đã kiểm tra, gọi đúng Service, trả Resource hoặc response theo hợp đồng API. Mọi truy vấn MySQL, tính giá, kiểm tra kho, lưu tệp R2 và chuyển trạng thái nằm ngoài Controller.                                                |
| **Service**             | Thực thi use case, gọi Policy khi cần quyền trên bản ghi, điều phối Repository và tích hợp ngoài, giữ transaction và xử lý quy tắc nghiệp vụ. Nhận dữ liệu đã kiểm tra, trả Model hoặc kết quả nghiệp vụ có kiểu rõ ràng.                              |
| **Repository**          | Truy vấn MySQL qua Eloquent, lọc, phân trang, tải quan hệ và khóa bản ghi khi được yêu cầu. Khi trả bản ghi, trả Eloquent Model, collection hoặc paginator chứa Model. Không trả JSON, Laravel Resource, HTTP response hoặc query builder cho lớp gọi. |
| **Model**               | Khai báo bảng, quan hệ, casts và cấu hình lưu trữ Eloquent.                                                                                                                                                                                            |
| **Policy / Gate**       | Quyết định quyền theo vai trò, quyền được cấp hoặc quyền sở hữu. Service gọi Policy sau khi Repository lấy Model nếu quyết định cần bản ghi.                                                                                                           |
| **API Resource**        | Chọn rõ trường được công khai và biến đổi dữ liệu thành JSON. Dùng quan hệ đã tải từ Repository. Không truy vấn, lưu tệp hoặc tính nghiệp vụ tại đây.                                                                                                  |

Các kiểm tra cần đọc dữ liệu nghiệp vụ, như SKU đã tồn tại, quyền với phiên chụp hoặc thiết bị còn trống, được Service thực hiện qua Repository và Policy phù hợp. Quy tắc ảnh hưởng đến tính toàn vẹn dữ liệu cần có ràng buộc MySQL tương ứng khi khả thi. Dùng ID hoặc slug từ route để Service tra qua Repository cho các luồng nghiệp vụ. [Laravel Routing](https://laravel.com/docs/13.x/routing), [Laravel Form Requests](https://laravel.com/docs/13.x/validation#form-request-validation)

## Thư mục và tên lớp

```text
src/                                  # React + Vite hiện có
backend/
  app/
    Http/
      Controllers/Api/V1/<Module>/
      Requests/<Module>/
      Resources/<Module>/
    Services/<Module>/
    Repositories/<Module>/
    Models/
    Policies/
    Enums/
    Jobs/
  routes/api.php
  database/{migrations,factories,seeders}/
  tests/{Feature,Unit}/
```

- Nhóm theo nghiệp vụ và dùng cùng tên module ở các lớp liên quan. Ví dụ `PhotoBooth`, `Catalog`, `Inventory`, `Sales`, `Payments`, `Rentals` và `Software`. Chỉ tạo thư mục hoặc lớp khi use case thực sự cần.
- Dùng constructor injection cho Service trong Controller và Repository trong Service. Một Repository cụ thể là đủ nếu chỉ có một cách truy cập dữ liệu. Thêm interface khi có nhu cầu thay implementation rõ ràng. Dùng lại Repository hiện có trước khi tạo mới cho cùng dữ liệu.
- Dùng tên Service theo nghiệp vụ và tên phương thức theo hành động, ví dụ `CheckoutService::placeOrder()`, `FrameService::create()` và `PhotoSessionService::saveResult()`. Controller không gọi Repository trực tiếp. Repository không gọi ngược Service hoặc Controller.

## Hợp đồng API và tính toàn vẹn dữ liệu

- Dữ liệu JSON thành công dùng `success`, `message` và `data`. Danh sách phân trang giữ `links` và `meta` khi có. Lỗi validation dùng HTTP `422` và `errors` theo từng trường. Dùng xử lý lỗi tập trung để giữ hợp đồng thống nhất.
- Service mở transaction cho các thao tác liên quan nhiều bản ghi. Repository thực hiện khóa hàng bên trong transaction đó. Dùng tiền VND dạng số nguyên hoặc `DECIMAL`, lưu snapshot giá khi đặt hàng và giữ trạng thái thanh toán độc lập với trạng thái đơn. Checkout cần chống tạo đơn trùng, kiểm tra tồn kho theo số lượng và tính lại tiền trên server. Luồng thuê cần kiểm tra khoảng thời gian trên từng thiết bị để chặn đặt trùng. [Laravel Database Transactions](https://laravel.com/docs/13.x/database#database-transactions)
- Service gọi Laravel Filesystem hoặc lớp tích hợp dùng chung để thao tác R2. Repository chỉ ghi object key và metadata vào MySQL. Khi một thao tác tác động cả MySQL và R2, Service phải dọn tệp mới nếu ghi DB thất bại và chỉ dọn tệp cũ sau khi commit và kiểm tra tham chiếu.
- Khi mở rộng API đã có, giữ tương thích với consumer hiện tại hoặc thống nhất contract mới trước khi sửa cả React và Laravel. Database dev/test phải tách khỏi dữ liệu đang sử dụng.

## Áp dụng cho Photo Booth Studio và Frame Management

Ví dụ luồng tạo khung từ Admin:

```text
POST /api/v1/admin/photobooth/frames
→ StoreFrameRequest → AdminFrameController::store()
→ FrameService::create()
→ kiểm tra quyền và layout, lưu tệp R2, gọi FrameRepository::create()
→ PhotoBoothFrame → FrameResource → HTTP 201
```

- **Database.** Dùng `photobooth_frame_categories`, `photobooth_frames`, `photobooth_sessions` và `photobooth_photos`. Nếu đã có migration `photobooth_templates` hoặc bảng phiên/ảnh từ Master Prompt, đối chiếu schema và hợp nhất bằng migration tương thích. Chỉ dùng một nguồn dữ liệu cho khung. Danh mục lấy từ MySQL. Service kiểm tra layout, tọa độ, kích thước và `captureIndex`, rồi ghi đồng bộ `layout_config` với các trường kích thước và số ảnh. Snapshot phiên gồm layout và object key của khung tại lúc bắt đầu để phiên đang chụp dùng đúng phiên bản.
- **R2.** Dùng `photobooth/frames/` và `photobooth/thumbnails/` cho tài nguyên công khai, `photobooth/results/` cho ảnh cá nhân riêng tư. Khung mới dùng object key mới. Giữ file khung cũ khi còn phiên tham chiếu. Cấu hình CORS của ảnh khung công khai để React có thể xuất ảnh từ Canvas. API chỉ cấp URL tải ảnh cá nhân có thời hạn sau khi kiểm tra quyền sở hữu.
- **Phiên chụp.** React xử lý webcam, hiệu ứng, Canvas và tải ảnh về trên thiết bị cho cả khách chưa đăng nhập. API công khai chỉ trả khung đang hoạt động và áp dụng rate limit khi tạo phiên. Tách lượt bắt đầu khỏi lượt hoàn tất để khách tải ảnh về vẫn được tính hoàn tất khi Studio báo kết quả. Khi khách đăng nhập để lưu, Service xác minh quyền đối với phiên ẩn danh bằng thông tin xác thực riêng của phiên. ID phiên riêng lẻ không đủ để nhận phiên. Chỉ tải ảnh đã ghép lên R2 sau khi người dùng chọn lưu.
- **Quản trị.** Tách quyền quản lý khung, xem thống kê và quyền truy cập ảnh cá nhân. Luồng thống kê dùng dữ liệu phiên trong MySQL. Quyền xem thống kê không mặc nhiên cấp quyền xem ảnh của khách.

## Làm việc song song giữa Codex và Gemini

1. Chia việc theo module hoặc lớp với đường dẫn file cụ thể. Mỗi lần chỉ giao một đầu mối sửa cùng migration, route chung, hợp đồng API hoặc file cấu hình chung. Chốt thay đổi ở các điểm này trước khi cả hai bên chỉnh code phụ thuộc.
2. Trước khi tạo lớp, route hoặc migration, tìm theo tên nghiệp vụ, tên bảng và endpoint trong workspace. Kiểm tra `git status` và diff nếu workspace đã có Git. Đọc phần đang có và nối tiếp công việc thay vì tạo một implementation song song.
3. Khi bàn giao, ghi endpoint, hợp đồng dữ liệu, thay đổi schema, file đã sửa và kết quả test vào `docs/PROGRESS.md` của giai đoạn. Chạy Laravel Feature Test cho các luồng API đã đổi và test frontend khi hợp đồng ảnh hưởng React. Kiểm thử giao dịch và khóa trên MySQL test riêng khi nghiệp vụ cần xác minh tranh chấp đồng thời.
