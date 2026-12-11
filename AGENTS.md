# Quy chuẩn màu giao diện MYFCam

Khi làm backend hoặc kết nối API, đọc và tuân thủ [Kiến trúc backend MYFCam](docs/ARCHITECTURE.md). Đối chiếu [tiến độ](docs/PROGRESS.md) trước khi nhận phần việc đang làm song song.

Áp dụng cho mọi thay đổi giao diện trong repo. Trước khi sửa hoặc thêm màn hình, mở màn hình hay component hiện có có cùng chức năng và dùng lại màu, class và trạng thái tương tác của nó. Giữ nền xanh đen, điểm nhấn vàng kim và chữ sáng. Chỉ đổi bảng màu hoặc giá trị biến CSS dùng chung khi người dùng yêu cầu đổi màu một cách rõ ràng.

## Cửa hàng

Lấy giá trị từ [styles.css](src/styles/styles.css) và dùng lại các class bổ sung trong [react.css](src/styles/react.css).

| Vai trò                                           | Biến CSS              | Giá trị hiện tại            |
| ------------------------------------------------- | --------------------- | --------------------------- |
| Nền chính                                         | `--bg-color`          | `#0b1410`                   |
| Nền trang About                                   | `--bg-dark-about`     | `#050907`                   |
| Nền các khối xen kẽ trên About                    | `--bg-dark-accent`    | `#0b1410`                   |
| Nền kính mờ                                       | `--bg-card`           | `rgba(255, 255, 255, 0.03)` |
| Viền nhẹ                                          | `--border-subtle`     | `rgba(255, 255, 255, 0.08)` |
| Chữ chính                                         | `--text-main`         | `#e8e8e8`                   |
| Chữ phụ                                           | `--text-muted`        | `#8a9b91`                   |
| Vàng thương hiệu                                  | `--accent-gold`       | `#d4af37`                   |
| Vàng sáng ở các trạng thái hover đã dùng biến này | `--accent-gold-hover` | `#fce883`                   |
| Lỗi và thao tác nguy hiểm                         | `--danger-red`        | `#e74c3c`                   |
| Thành công                                        | `--success-green`     | `#27ae60`                   |

`styles.css` có nhiều khối `:root`. Khai báo sau cùng của `--accent-gold` và `--text-main` cho màu thực tế là `#d4af37` và `#e8e8e8`. `#d4a351` là giá trị cũ của biến vàng ở đầu file. Giữ các sắc độ, nền trong suốt và đổ bóng riêng đang có trong component khi sửa các phần đó.

- Dùng `.btn.btn-gold` cho hành động chính, `.btn.btn-outline` cho nút phụ có viền và `.btn.btn-danger` cho thao tác nguy hiểm. Nút vàng chính hiện dùng chữ đen `#000`.
- Dùng `Status` từ [UI.jsx](src/components/UI.jsx) để hiển thị trạng thái đơn hàng. Màu hiện có là cam cho chờ xác nhận, xanh dương cho đang giao, xanh lá cho đã giao thành công và đỏ cho đã hủy. Giữ nhãn chữ bên cạnh màu.
- Với giỏ hàng, hộp thoại và menu di động, dùng lại `Overlay` cùng các class hiện có để giữ đúng màu nền, viền và lớp phủ.

## Quản trị `/admin`

Dùng các biến và class trong [admin.css](src/styles/admin.css). Biến `--dash-*` có phạm vi trong `.admin-dashboard`, `.dash-dialog` và `.dash-mobile-sidebar`. Khi thêm hộp thoại render qua portal, giữ class `.dash-dialog` để hộp thoại nhận đúng bảng màu.

| Vai trò           | Biến CSS         | Giá trị hiện tại |
| ----------------- | ---------------- | ---------------- |
| Nền dashboard     | `--dash-bg`      | `#08130e`        |
| Nền khối nội dung | `--dash-surface` | `#0e1c15`        |
| Nền nổi           | `--dash-raised`  | `#13251b`        |
| Viền              | `--dash-border`  | `#243a2c`        |
| Vàng nhấn         | `--dash-gold`    | `#d4af37`        |
| Chữ chính         | `--dash-text`    | `#e9eee9`        |
| Chữ phụ           | `--dash-muted`   | `#8ca093`        |

- Dùng `.dash-panel` cho khối nội dung và `.dash-button` với biến thể `primary`, `secondary` hoặc `danger` cho nút. Nút chính hiện có chữ `#142016` và nền hover `#e5c45a`.
- Khi sửa bộ chọn trạng thái đơn hàng, dùng `.dash-status-select` cùng class trạng thái tương ứng. Giữ vàng cho chờ xác nhận, xanh dương cho đang giao, xanh lá cho hoàn tất và đỏ cho đã hủy. Biểu đồ dùng các sắc độ đã khai báo trong [Overview.jsx](src/admin/Overview.jsx).

## Khi thêm hoặc sửa giao diện

1. Ưu tiên component và class hiện có, sau đó dùng `var(--...)` từ đúng khu vực nếu cần CSS riêng. Chỉ lấy giá trị màu trực tiếp từ component tương đương khi CSS hiện tại chưa có biến cho vai trò đó.
2. Giới hạn selector mới trong component liên quan. Giữ nguyên các khai báo `:root`, giá trị `--dash-*` và màu của các màn hình ngoài phạm vi yêu cầu. Không tự thêm palette, light mode, gradient hoặc sắc độ thương hiệu mới.
3. Khi kiểm tra trên trình duyệt, đối chiếu nền, chữ, viền và nút với màn hình tham chiếu ở desktop và mobile. Kiểm tra cả hover, focus bằng bàn phím, trạng thái đang chọn, vô hiệu hóa và lỗi nếu component có các trạng thái đó. Dùng DevTools xem giá trị màu đã tính nếu có nhiều khai báo cùng ghi đè.
