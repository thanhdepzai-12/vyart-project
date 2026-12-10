<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="dark">
    <meta name="supported-color-schemes" content="dark">
    <title>{{ $subject }}</title>
    <style>
        @media screen and (max-width: 480px) {
            .email-wrap { padding: 16px 10px !important; }
            .email-inset { padding-left: 18px !important; padding-right: 18px !important; }
            .email-amount { font-size: 36px !important; }
        }
        .email-link:focus-visible { outline: 2px solid #e8e8e8; outline-offset: 3px; }
        .email-button:hover { background: linear-gradient(180deg, #ffffff 0%, #edf2ef 65%, #c8d3cd 100%) !important; }
    </style>
</head>
<body bgcolor="#050907" style="margin:0;padding:0;background-color:#050907;color:#e8e8e8;font:15px/1.6 'Segoe UI',Arial,sans-serif">
    <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">
        VYART đã nhận thanh toán {{ $amount }} cho đơn {{ $code }}.
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#050907" style="background-color:#050907">
        <tr>
            <td class="email-wrap" align="center" style="padding:32px 16px">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0b1410" style="max-width:600px;background-color:#0b1410;border:1px solid #243a2c;border-radius:18px">
                    <tr>
                        <td class="email-inset" style="padding:24px 30px 18px">
                            <img src="{{ $logoUrl }}" alt="VYART" width="144" height="48" style="display:block;border:0;color:#d8e0dc;font:bold 20px 'Segoe UI',Arial,sans-serif">
                        </td>
                    </tr>
                    <tr>
                        <td class="email-inset" style="padding:0 30px">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#13251b" style="background-color:#13251b;border:1px solid #243a2c;border-radius:12px">
                                <tr>
                                    <td align="center" style="padding:26px 14px 22px">
                                        <h1 style="margin:0;color:#e8e8e8;font-size:17px;line-height:1.4;font-weight:600">
                                            <span aria-hidden="true" style="color:#d8e0dc">&#10003;&nbsp;</span>Thanh toán thành công
                                        </h1>
                                        <p class="email-amount" style="margin:6px 0 0;color:#d8e0dc;font-size:42px;line-height:1.2;font-weight:700;letter-spacing:-1px">{{ $amount }}</p>
                                    </td>
                                </tr>
                                <tr>
                                    <td align="center" style="padding:10px 14px;border-top:1px dashed #243a2c;color:#8a9b91;font-size:13px;overflow-wrap:anywhere">
                                        Mã đơn <strong style="color:#e8e8e8">{{ $code }}</strong>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td class="email-inset" style="padding:20px 30px 26px">
                            <p style="margin:0 0 16px;color:#e8e8e8">Cảm ơn {{ $name }} đã mua hàng tại VYART.</p>
                            <h2 style="margin:0 0 6px;color:#e8e8e8;font-size:18px;line-height:1.35">
                                @isset($items) Biên nhận đơn hàng @else {{ $title }} @endisset
                            </h2>
                            <p style="margin:0 0 16px;color:#8a9b91;font-size:13px">
                                {{ $method }}<br>
                                {{ $paidAt }} (giờ Việt Nam)
                            </p>

                            @isset($items)
                                <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
                                    <thead>
                                        <tr style="color:#8a9b91;font-size:13px">
                                            <th scope="col" align="left" style="padding:8px 12px 8px 0;border-bottom:1px solid #243a2c;font-weight:600">Sản phẩm</th>
                                            <th scope="col" align="right" style="padding:8px 0;border-bottom:1px solid #243a2c;font-weight:600">Thành tiền</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        @foreach ($items as $item)
                                            <tr style="color:#e8e8e8">
                                                <td style="padding:10px 12px 10px 0;border-bottom:1px solid #243a2c;overflow-wrap:anywhere">
                                                    {{ $item['title'] }}<br>
                                                    <small style="color:#8a9b91;font-size:13px">{{ $item['quantity'] }} × {{ $item['unitPrice'] }}</small>
                                                </td>
                                                <td align="right" style="padding:10px 0;border-bottom:1px solid #243a2c;white-space:nowrap">{{ $item['subtotal'] }}</td>
                                            </tr>
                                        @endforeach
                                    </tbody>
                                </table>
                            @else
                                <p style="margin:0 0 14px;color:#e8e8e8"><strong>{{ $product }}</strong><br>{{ $plan }}</p>
                                @if ($key)
                                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#13251b" style="table-layout:fixed;background-color:#13251b;border:1px solid #243a2c;border-radius:10px">
                                        <tr>
                                            <td style="padding:12px 14px;color:#e8e8e8">
                                                <strong style="font-size:13px">Mã access</strong><br>
                                                <code style="color:#d8e0dc;font:14px/1.65 Consolas,monospace;overflow-wrap:anywhere;word-break:break-all">{{ $key }}</code>
                                            </td>
                                        </tr>
                                    </table>
                                    <p style="margin:12px 0;color:#e8e8e8">
                                        <a class="email-link" href="{{ $downloadUrl }}" style="color:#d8e0dc;text-decoration:underline">Tải và cài phần mềm</a>, sau đó dán mã vào màn hình kích hoạt. Hãy giữ mã này riêng tư.
                                    </p>
                                @else
                                    <p style="margin:0 0 12px;color:#e8e8e8">Mở mục Phần mềm của tôi để xem hướng dẫn kích hoạt và thông tin bản quyền.</p>
                                @endif
                                <p style="margin:0;color:#8a9b91;font-size:13px">Tối đa {{ $deviceLimit }} thiết bị<br>Hạn dùng {{ $expires }}</p>
                            @endisset

                            <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px">
                                <tr>
                                    <td bgcolor="#d8e0dc" style="border-radius:6px;background-color:#d8e0dc">
                                        <a class="email-link email-button" href="{{ $url }}" style="display:inline-block;background-color:#d8e0dc;background-image:linear-gradient(180deg,#ffffff 0%,#d8e0dc 62%,#aebbb4 100%);color:#000;padding:11px 17px;border-radius:6px;font-size:14px;font-weight:bold;text-decoration:none">{{ $action }}</a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td class="email-inset" style="padding:14px 30px;border-top:1px solid #243a2c;color:#8a9b91;font-size:12px">
                            Email này được gửi sau khi VYART xác nhận thanh toán.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
