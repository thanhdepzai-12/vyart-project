<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="dark">
    <meta name="supported-color-schemes" content="dark">
    <title>Xác minh email VYART</title>
</head>
<body bgcolor="#08130e" style="margin:0;padding:0;background-color:#08130e;color:#e9eee9;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#08130e" style="background-color:#08130e">
        <tr>
            <td align="center" style="padding:32px 16px">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0e1c15" style="max-width:520px;background-color:#0e1c15;border:1px solid #243a2c;border-radius:20px">
                    <tr>
                        <td align="center" style="padding:38px 24px">
                            <div style="display:inline-block;border:1px solid #3a5144;border-radius:10px;padding:9px 13px;color:#dce4df;font-size:14px;font-weight:700;letter-spacing:.18em;line-height:20px">VYART</div>
                            <h1 style="margin:26px 0 10px;color:#e9eee9;font-weight:600;font-size:28px;line-height:1.2">Xác nhận email của bạn</h1>
                            <p style="margin:0;color:#a4b4a9;font-size:15px;line-height:1.55">Nhập mã này trong phần Cài đặt thanh toán của VYART. Mã hết hạn sau {{ $minutes }} phút.</p>
                            <table role="presentation" align="center" cellpadding="0" cellspacing="0" bgcolor="#08130e" style="margin:25px auto;background-color:#08130e;border:1px solid #3a5144;border-radius:12px">
                                <tr>
                                    <td style="padding:15px 20px;color:#e9eee9;font-family:Consolas,Monaco,'Courier New',monospace;font-weight:700;font-size:34px;line-height:1.2;letter-spacing:.17em;white-space:nowrap">{{ $code }}</td>
                                </tr>
                            </table>
                            <p style="margin:0;color:#a4b4a9;font-size:13px;line-height:1.5">Nếu bạn không yêu cầu mã, bạn có thể bỏ qua email này.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
