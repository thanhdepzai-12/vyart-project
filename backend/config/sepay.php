<?php

return [
    'enabled' => (bool) env('SEPAY_ENABLED', false),
    'mode' => env('SEPAY_MODE', 'live'),
    'booth_bridge_secret' => env('SEPAY_BOOTH_BRIDGE_SECRET'),
    'webhook_ips' => array_values(array_filter(array_map('trim', explode(',', (string) env('SEPAY_WEBHOOK_IPS', ''))))),
    'banks' => [
        'ACB' => [],
        'BIDV' => [],
        'KienLongBank' => ['klb'],
        'MBBank' => ['mb'],
        'MSB' => [],
        'OCB' => [],
        'Sacombank' => ['stb'],
        'ShinhanBank' => ['shbvn'],
        'TPBank' => ['tpb'],
        'Vietcombank' => ['vcb'],
        'VietinBank' => ['icb'],
        'VPBank' => ['vpb'],
    ],
];
