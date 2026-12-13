# Khung Photo Booth theo chủ đề

Bộ này có 18 mẫu. Mỗi chủ đề có hai mẫu cho từng bố cục. PNG chứa lớp trang trí với ô ảnh trong suốt. WebP là bản xem trước nhẹ, dùng nền trắng ở vị trí ô ảnh để dễ nhận ra bố cục.

| Chủ đề | `category` | Bố cục | `layout` | Hai mẫu mới |
| --- | --- | --- | --- | --- |
| Giáng sinh | `christmas` | Classic White 4-Cut | `4-cut` | Santa đêm Noel, Tuần lộc tuyết |
| Giáng sinh | `christmas` | Minimal Grid 2x2 | `grid-2x2` | Làng Noel, Cây thông đêm sao |
| Giáng sinh | `christmas` | Couple White 2-Cut | `2-cut` | Găng tay đôi, Chú bạn bánh gừng |
| Tết | `tet` | Classic White 4-Cut | `4-cut` | Mai đầu xuân, Đào hồng đón Tết |
| Tết | `tet` | Minimal Grid 2x2 | `grid-2x2` | Lân đón xuân, Bánh chưng xanh |
| Tết | `tet` | Couple White 2-Cut | `2-cut` | Đôi bao lì xì, Đèn lồng đỏ |
| Hoạt hình | `cartoon` | Classic White 4-Cut | `4-cut` | Thỏ trên mây, Mèo phi hành gia |
| Hoạt hình | `cartoon` | Minimal Grid 2x2 | `grid-2x2` | Thuyền giấy của Vịt, Khu rừng tí hon |
| Hoạt hình | `cartoon` | Couple White 2-Cut | `2-cut` | Gấu dâu tây, Đôi cánh cụt |

## Tải theo mục

Mở `/photobooth`, chọn **Khung theo chủ đề**, rồi chọn một trong ba bố cục. Mỗi nhóm có key cache và truy vấn riêng, ví dụ `GET /api/v1/photobooth/frames?category=tet&layout=grid-2x2&per_page=24`. Studio dùng lại danh sách đó khi mở từ một mẫu. Trang kết quả yêu cầu chủ đề đang chọn cùng số ảnh tương thích với lượt chụp.

| Bố cục | Canvas | Ô ảnh |
| --- | ---: | --- |
| Classic White 4-Cut | 1.200 × 3.600 | 4 ô xếp dọc |
| Minimal Grid 2x2 | 1.600 × 2.200 | 4 ô theo lưới 2 × 2 |
| Couple White 2-Cut | 1.200 × 1.900 | 2 ô xếp dọc |

Tệp được chia theo `<category>/<layout>/<mẫu>` trong [frame-themes](../backend/database/seeders/data/frame-themes). [Manifest](../backend/database/seeders/data/frame-themes/manifest.json) ghi slug và tọa độ ghép ảnh. Ba mẫu có khoảng trống chân khung rộng hơn để thấy họa tiết đầy đủ.

## Nạp bộ khung

Chạy từ thư mục `backend` trên môi trường có disk công khai đã cấu hình. Seeder nạp PNG và WebP qua `FrameService`, rồi lưu object key và layout trong cơ sở dữ liệu. Khi chạy lại, seeder bỏ qua slug đã có.

```powershell
php artisan db:seed --class=PhotoBoothThemeFrameSeeder
```

## Họa tiết tạo bằng ImageGen

Prompt chung yêu cầu một nền giấy minh họa 2D phủ kín khổ dọc, họa tiết chính ở chân khung, họa tiết nhỏ ở viền và vùng giữa là màu giấy liền mạch để cắt ô ảnh. Các mẫu Giáng sinh dùng màu đỏ cranberry, xanh thông và kem. Bộ Tết lấy hoa mai, đào, lân, bánh chưng, lì xì và đèn lồng Việt làm họa tiết. Bộ hoạt hình dùng nhân vật tự thiết kế và các tông pastel, vàng bơ, xanh đêm hoặc xanh băng theo từng mẫu. Ảnh tham khảo định hướng họa tiết Giáng sinh và cách trình bày ô trống.
