{{ $title }}

Xin chào {{ $name }},

Cảm ơn bạn đã mua hàng tại VYART. Chúng mình đã nhận thanh toán cho đơn {{ $code }}.
{{ $method }} · {{ $paidAt }} (giờ Việt Nam)

@isset($items)
@foreach ($items as $item)
- {{ $item['title'] }} · {{ $item['quantity'] }} × {{ $item['unitPrice'] }} = {{ $item['subtotal'] }}
@endforeach
@else
{{ $product }} · {{ $plan }}
@if ($key)
Mã access {{ $key }}
Tải và cài phần mềm tại {!! $downloadUrl !!}, sau đó dán mã access vào màn hình kích hoạt. Hãy giữ mã này riêng tư.
@else
Mở mục Phần mềm của tôi để xem hướng dẫn kích hoạt và thông tin bản quyền.
@endif
Tối đa {{ $deviceLimit }} thiết bị · Hạn dùng {{ $expires }}
@endisset

Tổng đã thanh toán {{ $amount }}
{{ $action }}
{!! $url !!}
