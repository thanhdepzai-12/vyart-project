# Hướng dẫn đẩy code lên Git — Mạnh Hiếu (Nhánh `ManhHieu`)

> **Lưu ý quan trọng:** File hướng dẫn này đã được thêm vào `.gitignore`, nên khi bạn chạy `git add .` file này sẽ **không** bị đẩy lên GitHub và không gây xung đột với các bạn khác.

## Phần việc được phân công
- **Nhánh của bạn:** `ManhHieu` (đã tách sẵn từ commit gốc `a6277d1` của nhánh `main`)
- **Phạm vi code:** Trang chủ, Giới thiệu, Cửa hàng sản phẩm/phụ kiện, Chi tiết sản phẩm, Đánh giá sao, Tối ưu Cache 2 tầng + Toast làm mới dữ liệu và Quản trị Danh mục/Thương hiệu/Tồn kho
- **Tổng số file trong gói:** 190 file (đang để sẵn ở trạng thái **chưa commit** để GitHub ghi nhận đúng tài khoản của bạn là tác giả).

---

## Các bước đẩy code lên GitHub (chỉ làm đúng 4 bước)

### Bước 1: Mở Terminal / Git Bash ngay trong thư mục `3-ManhHieu`
Kiểm tra nhanh trạng thái nhánh:
```bash
git status
```
Bạn sẽ thấy dòng đầu tiên là `On branch ManhHieu` cùng danh sách file phần việc của mình.

### Bước 2: Cài đúng Tên & Email trùng với tài khoản GitHub của bạn
*(Bắt buộc làm bước này để GitHub hiện đúng tên bạn trong mục Contributors / Commits cho cô kiểm tra)*
```bash
git config user.name "Ten-GitHub-Cua-Ban"
git config user.email "email-github-cua-ban@gmail.com"
```

### Bước 3: Nối tới kho GitHub chung của nhóm (hỏi Tiến Thành lấy link repo)
```bash
git remote add origin https://github.com/TAI_KHOAN/TEN_REPO.git
```
*(Nếu trước đó lỡ gõ sai link thì chạy `git remote set-url origin <link-dung>`)*

### Bước 4: Commit bằng tài khoản của bạn và Push nhánh lên GitHub
```bash
git add .
git commit -m "feat(ManhHieu): add storefront catalog, product reviews, 2-layer cache and inventory admin"
git push -u origin ManhHieu
```

### Bước 5: Tạo Pull Request gộp vào `main`
1. Mở link repo GitHub chung trên trình duyệt.
2. Bấm nút màu xanh **Compare & pull request** cho nhánh `ManhHieu` → chọn đích là **base: `main`**.
3. Ghi tiêu đề ngắn gọn (VD: `[ManhHieu] Hoàn thiện phần chức năng được giao`) rồi bấm **Create pull request**.
4. Nhờ Tiến Thành (hoặc các bạn trong nhóm) vào review và bấm **Merge pull request** — cả 5 nhánh đã được tách file không trùng nhau nên sẽ **không bị xung đột (0 merge conflict)**!
