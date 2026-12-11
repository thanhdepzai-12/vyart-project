# Kiểm thử trải nghiệm VYART

## Phạm vi và cách đọc kết quả

Kiểm thử mã nguồn tại máy phát triển. Website gồm React/Vite, Laravel và một tiến trình Node riêng cho quản lý buồng chụp. `/photobooth/studio` trên cửa hàng là luồng chụp ảnh trong trình duyệt. `/software` bán quyền sử dụng Photo Booth Desktop, `/download` cung cấp bộ cài và trang quản trị buồng có quy trình thu tiền, mở phiên, ghép máy và quản lý nhân viên riêng.

Chạy Chrome trên Windows ở 1440 × 880 và 390 × 880. Luồng tài khoản và checkout dùng bản build React với Laravel 13, PHP 8.4.7 và SQLite thử riêng. Luồng ca Photo Booth dùng bản build web của buồng chụp với API giả lập để tạo lỗi 503 và phiên hết hạn. Kiểm thử tự động của máy chủ buồng chạy cả nhánh thanh toán xác nhận tại quầy và SePay giả lập. Các hàng bên dưới chỉ xác nhận những tình huống được ghi.

## Triển khai ngày 10/12/2026

Đã cập nhật sáu bản sửa lên cửa hàng VYART và trang vận hành web Photo Booth qua cPanel. Đã đối chiếu nội dung từng tệp mới trên hosting với gói kiểm thử và xác nhận hai dịch vụ phản hồi. Chrome kiểm tra lại trên tên miền thật ở 1440 và 390 px. Xác nhận mật khẩu sai tạo 0 yêu cầu ghi và trang ca Photo Booth phục hồi sau lỗi 503 giả lập. Bộ cài Windows hiện hành là v4.0.2.

## Ma trận chức năng

| Vai trò | Trang hoặc chức năng | Tình huống | Kết quả | Bằng chứng |
| --- | --- | --- | --- | --- |
| Khách | Trang chủ, `/products`, phụ kiện | Điều hướng, danh mục, sắp xếp, giữ giỏ, làm mới danh mục và kết quả theo bộ lọc | Đạt | `app.test.jsx`, `catalog-freshness.test.jsx`, `CatalogCacheTest` |
| Khách | `/product-detail` | Ảnh, mô tả, liên kết sản phẩm, tình trạng hết hàng | Đạt | `app.test.jsx`, `shop.test.js` |
| Khách | Tìm kiếm và lọc | Tìm không có kết quả, xóa tìm kiếm, mở bộ lọc bằng Enter rồi đóng bằng Escape và trả focus | Đạt | Chrome 390 với Laravel |
| Khách | Tìm kiếm và lọc | Đổi nhanh nhiều bộ lọc đồng thời trong mạng chậm, quay lại và cuộn tới vị trí cũ | Chưa kiểm thử | Các ca tự động kiểm tra cache và giữ dữ liệu, chưa chạy tổ hợp này trên Chrome |
| Khách | Giỏ và quay lại sau khi đăng nhập | Thêm, sửa, xóa, giữ giỏ theo điều hướng, tiếp tục checkout sau đăng nhập | Đạt | Chrome 390 với Laravel, `app.test.jsx`, `shop.test.js`, `CommerceTest` |
| Khách | Đăng ký và đăng nhập | Tạo tài khoản, email trùng, chuyển trang sau xác thực, quyền truy cập trực tiếp | Đạt | `IdentityTest`, `app.test.jsx` |
| Khách | `/register` | Xác nhận sai, giữ tên/email, sửa lại hợp lệ, mật khẩu Unicode quá giới hạn byte | Đã sửa và xác minh | UX-01, Chrome 1440/390, `app.test.jsx` |
| Khách | `/login?mode=forgot` | Thư bằng mail giả lập, mã sai/hết hạn, mã và token chỉ dùng một lần | Đạt | `IdentityTest`, `app.test.jsx` |
| Khách | Form đặt lại mật khẩu | Xác nhận sai, sửa lại, token còn hiệu lực sau khi gặp lỗi xác nhận | Đã sửa và xác minh | UX-01, Chrome 1440/390, `IdentityTest`, `app.test.jsx` |
| Khách | Google OAuth | Phiên đăng nhập Google thử, liên kết email xác minh, điều hướng đến form đặt mật khẩu | Đạt | Google giả lập trong `IdentityTest`, `app.test.jsx` |
| Khách | Google OAuth và email khôi phục thật | OAuth với Google và nhận thư trong Gmail | Bị chặn | Chưa có phiên hoặc hộp thư thử bên ngoài |
| Khách | Giới thiệu, liên hệ, URL không tồn tại | Trang giới thiệu, form liên hệ qua tích hợp giả lập, 404 | Đạt | `app.test.jsx` |
| Khách hàng | `/profile?tab=account` | Đổi mật khẩu, đặt mật khẩu sau Google, giữ dữ liệu và đưa focus vào xác nhận | Đã sửa và xác minh | UX-01, Chrome với phiên Laravel, Google giả lập trong `app.test.jsx`, `IdentityTest` |
| Khách hàng | Danh bạ giao hàng | Lưu địa chỉ đầu tiên, quay lại checkout, từ chối địa chỉ không thuộc người dùng | Đạt | `app.test.jsx`, `CommerceTest` |
| Khách hàng | Danh bạ giao hàng | Chọn tỉnh và phường, lưu địa chỉ thứ hai, đổi mặc định, checkout hiển thị đúng địa chỉ vừa chọn | Đạt | Chrome 390 với Laravel và danh mục địa chỉ đi kèm bản build |
| Khách hàng | Danh bạ giao hàng | Lưu tỉnh hoặc phường còn thiếu trong danh mục và tiếp tục checkout với địa chỉ mới | Đã sửa và xác minh | UX-06, Chrome 390 với Laravel, `app.test.jsx` |
| Khách hàng | `/checkout` | COD, giữ tồn kho, khôi phục tồn khi hủy, trùng yêu cầu, giá và mã ưu đãi | Đạt | Chrome 390 với Laravel, `CommerceTest`, `app.test.jsx` |
| Khách hàng | `/checkout`, nhập mã giảm giá | Nhấn Enter khi có giỏ và địa chỉ, mã không hợp lệ, gửi liên tiếp | Đã sửa và xác minh | UX-02, Chrome 1440/390 với Laravel, `app.test.jsx` |
| Khách hàng | `/checkout`, phương thức thanh toán | Lỗi tải SePay, thử lại và giữ ghi chú | Đã sửa và xác minh | UX-04, Chrome 1440/390 giả lập 503, `app.test.jsx` |
| Khách hàng | `/checkout/payment` | QR, hết hạn, tự chuyển thành công, thanh toán xác nhận muộn | Đạt | `SepayPaymentTest`, `app.test.jsx`. Không chuyển tiền thật |
| Khách hàng | Hồ sơ đơn hàng, đánh giá | Trạng thái thanh toán, hủy đơn đủ điều kiện, đánh giá và chỉnh sửa | Đạt | `CommerceTest`, `ProductReviewTest`, `app.test.jsx` |
| Admin cửa hàng | `/admin`, sản phẩm, phụ kiện và kho | Tìm/lọc, tạo/sửa/ẩn, upload ảnh WebP, tồn kho và quyền thao tác | Đạt | `CommerceTest`, `app.test.jsx`, `admin-dashboard.test.jsx` |
| Admin cửa hàng | Danh mục, hãng, metadata | Tạo/sửa, quyền, audit | Đạt | `AdminDashboardSecurityAndRbacTest`, `CategoryIndexTest` |
| Admin cửa hàng | Đơn hàng, đơn cũ và tồn kho | Tạo đơn thủ công, chi tiết giao nhận, đổi trạng thái, cấm thao tác thiếu quyền | Đạt | `CommerceTest`, `app.test.jsx` |
| Admin hệ thống | Khách, nhân viên, vai trò | Đăng nhập với admin gốc thử, tìm kiếm, ẩn thao tác với khách, cấp quyền qua chức năng hợp lệ | Đạt | Chrome 1440 với Laravel, `IdentityTest`, `AdminDashboardSecurityAndRbacTest`, `admin-dashboard.test.jsx` |
| Khách và khách hàng | Mở trực tiếp trang cần quyền | Khách hàng mở `/admin` bị từ chối, phiên hết hạn mở `/download` quay lại đăng nhập | Đạt | Chrome với Laravel, phiên thử hết hạn bằng cách xóa cookie |
| Admin hệ thống | Dashboard, báo cáo, cấu hình và audit | Phân kỳ, API báo cáo, Excel, kết quả cũ không ghi đè, nhật ký và phân quyền | Đạt | `AdminReportsAndAuditTest`, `AdminDashboardSecurityAndRbacTest`, `admin-dashboard.test.jsx` |
| Admin hệ thống | SePay và email | OTP giả lập, kiểm tra kết nối thử, khóa HMAC, trạng thái chuyển khoản | Đạt | `SepayPaymentTest`, `admin-dashboard.test.jsx`. Cấu hình thật để nguyên |
| Khách Photo Booth | `/photobooth`, studio và kết quả | Chọn khung, filter, bộ đếm, chặn bấm chụp liên tiếp, ghép ảnh, lỗi quyền camera | Đạt | `photobooth-ui.test.jsx`, `photobooth.test.js`, `PhotoBoothSessionAndGalleryTest` |
| Khách Photo Booth | Camera thật và gián đoạn | Thiết bị vật lý bận hoặc bị rút lúc đếm ngược, phục hồi trên Safari iOS, lưu ảnh vào máy thật | Bị chặn | Chưa có thiết bị hoặc phiên Safari thử. Kiểm thử trình duyệt dùng camera giả lập hoặc từ chối quyền |
| Khách Photo Booth | Hồ sơ ảnh, phần mềm, bộ cài | Phiên khách sang tài khoản, lưu và xóa ảnh, mua hoặc nhận gói thử, cấp key, quyền tải bộ cài | Đạt | `PhotoBoothSessionAndGalleryTest`, `DesktopPhotoTest`, `CommerceTest`, `photobooth-ui.test.jsx`, `app.test.jsx` |
| Khách Photo Booth | Màn thanh toán phần mềm thành công | Lỗi tải mã kích hoạt sau giao dịch đã thanh toán, thử lại để lấy mã | Đã sửa và xác minh | UX-05, Chrome 1440/390 giả lập 503, `app.test.jsx` |
| Quản trị Photo Booth | `/admin/photobooth`, khung và danh mục | Mở trực tiếp trang khung, tìm, nhập PNG, khung trong suốt, trùng khung, sửa ô, publish và kiểm tra quyền | Đạt | Chrome 1440 với Laravel, `PhotoBoothAdminFrameTest`, `photobooth-ui.test.jsx`, `admin-dashboard.test.jsx` |
| Quản trị Photo Booth | `/admins` trên máy chủ buồng | Kích hoạt, ghép máy, quyền quản lý cấu hình và dữ liệu cô lập giữa hai cửa hàng | Đạt | `hosting.test.cjs`, `preview-flow.test.cjs` |
| Nhân viên Photo Booth | `/employee` trên máy chủ buồng | PIN, mở phiên, bù số tiền thiếu, ảnh theo quyền | Đạt | `preview-flow.test.cjs` |
| Quản trị và nhân viên Photo Booth | Trang phiên chụp dùng chung | Lỗi lấy ca, có nút thử lại, tự xóa lỗi khi cập nhật thành công | Đã sửa và xác minh | UX-03, Chrome 1440/390 với nhân viên và 1440 với quản trị, API giả lập |
| Khách tại buồng Photo Booth | App Windows v4.0.2 | Ghép máy thử, lưu lỗi rồi bấm lại, hoàn tất phiên và không gọi hộp thoại in | Đạt | Chạy bản Windows với máy chủ giả lập, không dùng máy in |

## Lỗi tái hiện và đã sửa

| Mã lỗi | Mức độ | Vai trò và trang | Vấn đề | Cách xử lý | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| UX-01 | P2 | Đăng ký, khôi phục, cài đặt tài khoản | Xác nhận mật khẩu sai vẫn gửi API. Lỗi nằm ở mật khẩu chính hoặc toast, người dùng phải tìm trường cần sửa. | Kiểm tra tại trình duyệt, nối lỗi với trường nhập, tự bỏ lỗi sau khi sửa. Laravel giữ kiểm tra `confirmed`. | Đã sửa và xác minh |
| UX-02 | P1 | Khách mua hàng, checkout | Enter trong ô mã giảm giá gửi yêu cầu đặt đơn. Với mã không hợp lệ, máy chủ từ chối sau khi yêu cầu đặt đơn đã được gửi. | Dùng hai form có tác vụ riêng, khóa lần gửi trùng và đưa lỗi ưu đãi vào đúng ô. | Đã sửa và xác minh |
| UX-03 | P2 | Ca làm việc Photo Booth | 503 khiến màn hình báo lỗi cùng lúc vẫn ghi đang tải. Khi poll thành công, lỗi cũ vẫn còn. | Hiện nút thử lại, xóa lỗi tải khi đã có kết quả, bỏ qua phản hồi cũ khi tải lại sau thao tác. | Đã sửa và xác minh |
| UX-04 | P2 | Khách mua hàng, phương thức thanh toán | Lỗi đọc các phương thức khiến lựa chọn chuyển khoản biến mất mà không có phản hồi. | Hiện tải, báo lỗi và cho thử lại ngay trong vùng phương thức. | Đã sửa và xác minh |
| UX-05 | P2 | Khách mua phần mềm, thanh toán thành công | Lỗi lấy mã kích hoạt làm mã không xuất hiện và khách phải mở Hồ sơ để lấy. | Thêm phản hồi tải và nút thử lại tại chỗ, giữ trạng thái thanh toán đã xác nhận. | Đã sửa và xác minh |
| UX-06 | P1 | Khách mua hàng, danh bạ giao hàng | Khách ở địa chỉ ngoài danh mục chọn sẵn bị kẹt ở trường bắt buộc. | Thêm mục “khác” để nhập tỉnh, phường và tên đường theo đúng trường Laravel hiện có. | Đã sửa và xác minh |

### UX-01 · Kiểm tra xác nhận mật khẩu

1. Vào đăng ký, link đặt lại mật khẩu hoặc Hồ sơ → Tài khoản. Nhập hai chuỗi khác nhau rồi gửi. Với đăng ký, điền tên và email hợp lệ để qua kiểm tra bắt buộc.
2. Trước sửa, Network ghi một `POST /auth/register`, `POST /auth/reset-password` hoặc `PUT /auth/password` cho mỗi lượt bấm sai. Dưới cấu hình độ trễ mô phỏng 520 ms, lỗi đặt lại xuất hiện sau 539–567 ms trong hai lượt đo và lỗi đổi mật khẩu sau 727 ms trong một lượt. Chưa có số đo đáng tin cậy cho thời điểm lỗi đăng ký trước sửa.
3. `PasswordFields.jsx` dùng chung quy tắc xác nhận và giới hạn mật khẩu hiện có của Laravel. `Login.jsx` và `AccountSettings.jsx` kiểm tra trước khi gọi API. Trường xác nhận hiện “Mật khẩu nhập lại chưa khớp.” ngay bên dưới, có `aria-invalid`, `aria-describedby` và được đưa focus vào khi gửi. Tên, email và mật khẩu mới vẫn còn. API phát hiện mật khẩu sai vẫn trả 422, kể cả khi gọi trực tiếp.
4. Sau sửa, Chrome ghi 0 lượt gửi trong các ca sai. Thời gian đến khi DOM có thông báo là 1–3 ms trong năm lượt đo với cùng cấu hình mạng. Đây là thời gian cập nhật giao diện tại máy thử. Kiểm thử thêm việc bỏ lỗi khi hai ô khớp, đăng ký trên desktop/mobile, xác nhận ngắn hơn 8 ký tự, quá 72 byte UTF-8, đổi mật khẩu hợp lệ và Google OAuth giả lập.

### UX-02 · Enter trong ô mã giảm giá

1. Đăng nhập bằng khách thử có địa chỉ, thêm một sản phẩm rồi vào checkout. Nhập một mã không tồn tại và nhấn Enter.
2. Trước sửa, sự kiện submit thuộc nút **Xác nhận đặt hàng**. Network ghi một `POST /orders` và 0 `POST /checkout/discount`. Nguyên nhân là ô mã nằm trong form đặt đơn và nút áp dụng dùng `type="button"`.
3. `Checkout.jsx` đặt mã giảm giá trong form riêng. Nút đặt đơn mobile tham chiếu đúng form đặt hàng, và nút áp dụng gửi form mã. Sau sửa, cùng thao tác ghi 0 `POST /orders` và 1 `POST /checkout/discount`. Test gửi liên tiếp chỉ phát sinh một lượt kiểm tra. Test đặt COD và tạo QR chuyển khoản vẫn qua.

### UX-03 · Lỗi tải dữ liệu ca Photo Booth

1. Mở `/employee`, chọn nhân viên thử, nhập PIN và trả 503 từ API `/__booth/action/operations`. Sau đó cho lần tải tiếp theo trả 200.
2. Trước sửa, Chrome 390/1440 ghi nhận thông báo lỗi đồng thời với “Đang tải dữ liệu...”, không có nút thử lại. Lỗi vẫn xuất hiện sau khi màn phiên chụp đã hiện. `Operations.jsx` dùng cùng lỗi cho cả tải dữ liệu và thao tác, và chỉ căn cứ vào thiếu dữ liệu để hiện trạng thái đang tải.
3. Sau sửa, 503 hiện lỗi và nút **Thử lại**. Bấm thử lại tải được danh sách và bỏ thông báo cũ ở cả hai kích thước với nhân viên, và ở desktop với quản trị. 401 đưa nhân viên về đăng nhập ca. Poll tự động tránh chạy chồng trong lúc đang tải. Một lần tải sau cập nhật dữ liệu được ưu tiên hơn phản hồi cũ.

### UX-04 · Lỗi tải phương thức thanh toán

1. Mở checkout với giỏ và địa chỉ hợp lệ rồi giả lập 503 từ `GET /payments/options`. Trước sửa, giao diện tiếp tục hiện COD và không báo phần chuyển khoản tải thất bại. Bài kiểm thử hồi quy tìm nút thử lại đã thất bại trước khi sửa.
2. `Checkout.jsx` hiện trạng thái kiểm tra và nút **Thử tải lại phương thức** khi API lỗi. Chạy lại trên Chrome desktop và mobile với 503 rồi 200. Có hai lượt đọc, tùy chọn chuyển khoản xuất hiện và ghi chú vẫn còn.

### UX-05 · Lỗi đọc mã kích hoạt sau khi thanh toán phần mềm

1. Mở màn giao dịch phần mềm đã có trạng thái `paid`. Trả 503 từ API lấy mã kích hoạt. Trước sửa, trình xử lý bỏ qua lỗi và màn thành công chỉ có thể dẫn khách sang Hồ sơ.
2. `CheckoutPayment.jsx` hiện trạng thái lấy mã và nút **Thử tải lại mã** khi có lỗi kết nối, 429 hoặc lỗi máy chủ. Chạy lại trên Chrome desktop và mobile với 503 rồi 200. Có hai lượt đọc mã, mã xuất hiện sau lần thử lại và tiêu đề thanh toán thành công vẫn giữ.

### UX-06 · Địa chỉ ngoài danh mục đi kèm

1. Tại Hồ sơ → Địa chỉ, mở form thêm địa chỉ. Trước sửa, Chrome đếm 15 lựa chọn tỉnh hoặc thành phố. Chọn trường này là bắt buộc và form chưa có ô nhập địa phương ngoài danh mục. Trường phường và tên đường cũng dùng các lựa chọn cố định.
2. `AddressBook.jsx` thêm lựa chọn “khác” và các ô văn bản tương ứng. Tỉnh và phường vẫn bắt buộc. Độ dài tối đa 100 ký tự theo `StoreShippingAddressRequest`, tên đường vẫn tùy chọn. Bố cục dùng các class của form địa chỉ hiện có.
3. Sau sửa, Chrome mobile gửi địa chỉ ngoài danh mục tới Laravel, đặt làm mặc định, quay lại checkout và đọc đúng địa chỉ. Chrome desktop kiểm tra các trường bổ sung nằm trong khung nhìn. Vitest kiểm tra cả tỉnh ngoài danh mục và trường hợp tỉnh có sẵn nhưng phường cần nhập riêng.

## Rủi ro tìm thấy khi đọc code

- `BankInstructions.jsx` tự kiểm tra lại khi API trạng thái QR lỗi. Giao diện giữ trạng thái gần nhất trong thời gian lỗi. Chưa đo khi chuyển qua lại giữa trình duyệt và app ngân hàng trên điện thoại trong lúc mất mạng.

## Phần còn lại

- OAuth Google thật, Gmail nhận OTP/biên nhận, webhook SePay và ngân hàng thật, bộ cài tải với phiên production và các quyền gắn tài khoản thật nằm ngoài kết quả local. Cần môi trường hoặc tài khoản thử phù hợp để xác nhận.
- Camera vật lý, thao tác hệ thống chia sẻ trên điện thoại, ngắt thiết bị giữa phiên, bàn phím hệ điều hành di động và các tình huống phiên bị gián đoạn cần kiểm thử trên thiết bị thật.
- Các tác vụ vận hành đầy đủ của mỗi ca Photo Booth, các màn hình quản trị ở mọi kích thước và một số hành trình ngoại lệ vẫn còn các ô chưa kiểm thử trong ma trận.

## Đề xuất UX cần xác minh

- Thử tình huống sau khi khách quay lại từ app ngân hàng với mạng chập chờn. Nếu trạng thái chờ kéo dài khiến khách không biết hệ thống đã kiểm tra lần nào, bổ sung thời điểm lần kiểm tra gần nhất để họ có thông tin khi liên hệ đối soát.

## Kết quả kiểm thử tự động

- `npm test` qua 18 bài Node và 82 bài Vitest.
- PHPUnit qua 72 bài với 1.206 xác nhận. Pint qua với file kiểm thử Laravel đã thay đổi.
- Build Vite của cửa hàng và bản web Photo Booth đều thành công. Máy chủ Photo Booth qua 5 bài Node. Kịch bản chạy Windows v4.0.2 với máy chủ giả lập qua.
