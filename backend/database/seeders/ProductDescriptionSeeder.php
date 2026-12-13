<?php

namespace Database\Seeders;

use Illuminate\Database\Query\Builder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class ProductDescriptionSeeder extends Seeder
{
    public function run(): void
    {
        $descriptions = [
            'FB-CAM-08WVNPZ6IOECMSZ9WLEP' => 'Canon EOS R8 là máy ảnh mirrorless full-frame 24,2 MP dùng ngàm RF. Bản này gồm thân máy. Bạn có thể chọn ống kính góc rộng để chụp phong cảnh hoặc ống kính tiêu cự dài hơn để chụp chân dung.',
            'FB-CAM-5UR2WSK2ZPWTMBY21RRW' => 'Fujifilm X-E5 là máy ảnh ngàm X với kính ngắm điện tử đặt lệch về bên trái. Bản thân máy phù hợp khi bạn đã có ống kính ngàm X hoặc muốn tự chọn một ống kính gọn cho ảnh đường phố.',
            'FB-CAM-BQ1MPM7YZDTCPFQBY7OH' => 'Fujifilm X-M5 có cảm biến APS-C 26,1 MP. Bộ máy đi cùng ống kính zoom XC 15–45mm, cho góc rộng khi chụp nhóm và có thể thu khung hình lại khi chụp chi tiết.',
            'FB-CAM-K6D6PKDFRV6WVT8GQZBV' => 'Sony ZV-E10 II là máy ảnh APS-C ngàm E dành cho quay vlog và sản xuất video. Ngàm ống kính rời giúp bạn chọn góc rộng để tự quay hoặc đổi ống kính khi quay cận cảnh.',
            'FB-CAM-SUVFAUBLSCP7JR0ZIODU' => 'Mã máy và cấu hình của sản phẩm này đang được xác nhận. Liên hệ MYFCam để kiểm tra tên model và phụ kiện đi kèm trước khi đặt hàng.',
            'FB-CAM-CPM2XZGI5GTD2NGT1VFY' => 'Canon EOS R8 dùng cảm biến full-frame 24,2 MP và ngàm RF. Thân máy gọn phù hợp cho chụp chân dung, du lịch và quay video với ống kính RF phù hợp.',
            'FB-CAM-EXYETGOFVEUK2GIX3TEV' => 'Fujifilm X-S20 dùng cảm biến APS-C X-Trans CMOS 4 và ngàm X. Bộ sản phẩm có ống kính Fujifilm đi kèm. Liên hệ MYFCam để xác nhận tiêu cự của ống kính trong bộ máy.',
            'FB-CAM-N4CDSUWMEREDZYFQRAT6' => 'Fujifilm X100VI là máy ảnh compact với ống kính cố định 23mm F2, tương đương góc nhìn 35mm trên full-frame. Tiêu cự này phù hợp để chụp đường phố, du lịch và chân dung có bối cảnh.',
            'FB-CAM-ZKDFFJGFXIGZDKVPTGNW' => 'Canon EOS R7 là máy ảnh mirrorless APS-C 32,5 MP dùng ngàm RF. Máy có hai khe thẻ nhớ SD UHS-II và phù hợp cho chụp ảnh chuyển động, thể thao hoặc động vật.',
            'FB-ACC-7MSLQMN3TDVAEALBTGJA' => 'Ulanzi TT-01 là đèn flash chụp ảnh không dây dùng để bổ sung ánh sáng khi chụp chân dung hoặc ảnh sản phẩm. Kiểm tra kết nối và khả năng tương thích với máy ảnh trước khi đặt.',
            'FB-ACC-MR7JLXFLQJPZGCM9MBGC' => 'Pin i-Discovery LP-E12 dùng làm pin thay thế hoặc dự phòng cho thân máy Canon hỗ trợ mã LP-E12, như EOS M50. Kiểm tra mã pin trong hướng dẫn của máy trước khi mua.',
            'FB-ACC-BXFAXUCOSF9G4GYU1AMU' => 'Sony NP-FW50 là pin sạc dự phòng cho các thiết bị Sony sử dụng mã pin NP-FW50. Hãy đối chiếu đúng mã trên pin hiện tại hoặc trong hướng dẫn của máy.',
            'FB-ACC-TLGGTNPM8WQLGQWHVNNJ' => 'Canon LP-E12 là pin sạc dành cho các thân máy tương thích, chẳng hạn Canon EOS M và EOS M50. Có thể mang theo làm pin dự phòng khi chụp hoặc quay trong thời gian dài.',
            'FB-ACC-VYJKVNIKXU6HUZ0FPY8B' => 'Sony E 11mm F1.8 là ống kính góc siêu rộng cho máy ảnh Sony ngàm E APS-C. Góc nhìn rộng hữu ích khi tự quay vlog, chụp nội thất hoặc chụp trong không gian hẹp.',
            'FB-ACC-ZFUZTHLFPYLEZ20HS3SV' => 'Godox V860III là đèn flash gắn máy dùng pin sạc. Dòng đèn có nhiều phiên bản cho các hệ máy khác nhau, vì vậy cần chọn đúng phiên bản ngàm và TTL tương thích với thân máy.',
        ];

        DB::transaction(function () use ($descriptions): void {
            foreach ($descriptions as $sku => $description) {
                DB::table('products')->where('sku', $sku)->whereNull('deleted_at')
                    ->where(fn (Builder $query) => $query->whereNull('description')->orWhereRaw("TRIM(description) = ''"))
                    ->update(['description' => $description, 'updated_at' => now()]);
            }
        });
    }
}
