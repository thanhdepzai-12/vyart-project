<?php

return [
    'enabled' => (bool) env('CATALOG_CACHE_ENABLED', true),
    'store' => env('CATALOG_CACHE_STORE'),
    'list_ttl_seconds' => max(10, (int) env('CATALOG_LIST_CACHE_TTL', 300)),
    'detail_ttl_seconds' => max(10, (int) env('CATALOG_DETAIL_CACHE_TTL', 300)),
    'taxonomy_ttl_seconds' => max(10, (int) env('CATALOG_TAXONOMY_CACHE_TTL', 600)),
    'version_ttl_seconds' => max(60, (int) env('CATALOG_VERSION_CACHE_TTL', 86400)),
];
