<?php

namespace App\Services\Catalog;

use App\Http\Resources\Catalog\ProductResource;
use Illuminate\Contracts\Cache\Repository as CacheRepository;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class CatalogCacheService
{
    private const VERSION_KEY = 'catalog:public:version';

    private const REV_KEY = 'catalog:public:rev';

    private bool $pendingCommitBump = false;

    public function enabled(): bool
    {
        return (bool) config('catalog_cache.enabled', true);
    }

    public function currentVersion(): string
    {
        if (! $this->enabled()) {
            return $this->computeDatabaseFingerprint();
        }

        $store = $this->store();
        $cached = $store->get(self::VERSION_KEY);
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }

        $version = $this->computeDatabaseFingerprint();
        $store->put(self::VERSION_KEY, $version, (int) config('catalog_cache.version_ttl_seconds', 86400));

        return $version;
    }

    public function bumpVersion(): void
    {
        if (! $this->enabled()) {
            return;
        }

        if (DB::transactionLevel() > 0) {
            if ($this->pendingCommitBump) {
                return;
            }
            $this->pendingCommitBump = true;
            DB::afterCommit(function (): void {
                $this->pendingCommitBump = false;
                $this->performBump();
            });
            DB::afterRollBack(function (): void {
                $this->pendingCommitBump = false;
            });

            return;
        }

        $this->performBump();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @param  callable(): array<string, mixed>  $resolver
     * @return array{payload: array<string, mixed>, version: string, etag: string, hit: bool}
     */
    public function rememberList(array $filters, callable $resolver): array
    {
        $normalized = $this->normalizeListFilters($filters);

        return $this->remember(
            scope: 'list',
            keyParts: $normalized,
            ttlSeconds: (int) config('catalog_cache.list_ttl_seconds', 300),
            resolver: $resolver,
        );
    }

    /**
     * @param  callable(): array<string, mixed>  $resolver
     * @param  list<string>|null  $fields
     * @return array{payload: array<string, mixed>, version: string, etag: string, hit: bool}
     */
    public function rememberDetail(string $key, ?string $type, callable $resolver, ?array $fields = null): array
    {
        $keyParts = ['key' => trim($key), 'type' => $type ? trim($type) : null];
        if ($fields !== null && $fields !== []) {
            $sorted = $fields;
            sort($sorted);
            $keyParts['fields'] = implode(',', $sorted);
        }

        return $this->remember(
            scope: 'detail',
            keyParts: $keyParts,
            ttlSeconds: (int) config('catalog_cache.detail_ttl_seconds', 300),
            resolver: $resolver,
        );
    }

    /**
     * @param  callable(): array<string, mixed>  $resolver
     * @return array{payload: array<string, mixed>, version: string, etag: string, hit: bool}
     */
    public function rememberBrands(callable $resolver): array
    {
        return $this->remember(
            scope: 'brands',
            keyParts: ['all' => true],
            ttlSeconds: (int) config('catalog_cache.taxonomy_ttl_seconds', 600),
            resolver: $resolver,
        );
    }

    /**
     * @param  callable(): array<string, mixed>  $resolver
     * @return array{payload: array<string, mixed>, version: string, etag: string, hit: bool}
     */
    public function rememberCategories(int $page, int $perPage, callable $resolver): array
    {
        return $this->remember(
            scope: 'categories',
            keyParts: ['page' => $page, 'per_page' => $perPage],
            ttlSeconds: (int) config('catalog_cache.taxonomy_ttl_seconds', 600),
            resolver: $resolver,
        );
    }

    /**
     * @param  array{payload: array<string, mixed>, version: string, etag: string, hit: bool}  $entry
     */
    public function toHttpResponse(Request $request, array $entry): JsonResponse|Response
    {
        $headers = [
            'ETag' => $entry['etag'],
            'X-Catalog-Version' => $entry['version'],
            'X-Catalog-Cache' => $entry['hit'] ? 'HIT' : 'MISS',
            'Cache-Control' => 'public, max-age=0, must-revalidate',
        ];

        $ifNoneMatch = trim((string) $request->headers->get('If-None-Match', ''));
        if ($ifNoneMatch !== '' && $this->etagMatches($ifNoneMatch, $entry['etag'])) {
            return response('', 304, $headers);
        }

        return response()->json($entry['payload'], 200, $headers);
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function normalizeListFilters(array $filters): array
    {
        $useCursor = ($filters['pagination'] ?? null) === 'cursor' || array_key_exists('cursor', $filters);
        $normalized = [
            'mode' => (string) ($filters['mode'] ?? 'sale'),
            'sort' => (string) ($filters['sort'] ?? 'latest'),
            'per_page' => max(1, min(100, (int) ($filters['per_page'] ?? 24))),
        ];
        if ($useCursor) {
            $normalized['pagination'] = 'cursor';
            $normalized['cursor'] = isset($filters['cursor']) && is_string($filters['cursor']) ? trim($filters['cursor']) : '';
        } else {
            $normalized['page'] = max(1, (int) ($filters['page'] ?? 1));
        }

        if (isset($filters['fields']) && is_string($filters['fields']) && trim($filters['fields']) !== '') {
            $parsedFields = ProductResource::parseFields($filters['fields'], allowAdmin: false);
            if ($parsedFields !== null && $parsedFields !== []) {
                sort($parsedFields);
                $normalized['fields'] = implode(',', $parsedFields);
            }
        }

        if (isset($filters['type']) && $filters['type'] !== '') {
            $normalized['type'] = (string) $filters['type'];
        }
        if (isset($filters['q']) && trim((string) $filters['q']) !== '') {
            $normalized['q'] = mb_strtolower(trim((string) $filters['q']));
        }
        foreach (['category_id', 'brand_id', 'min_price', 'max_price'] as $intKey) {
            if (isset($filters[$intKey]) && $filters[$intKey] !== '') {
                $normalized[$intKey] = (int) $filters[$intKey];
            }
        }
        foreach (['in_stock', 'on_sale', 'is_featured'] as $boolKey) {
            if (isset($filters[$boolKey]) && filter_var($filters[$boolKey], FILTER_VALIDATE_BOOLEAN)) {
                $normalized[$boolKey] = true;
            }
        }

        ksort($normalized);

        return $normalized;
    }

    /**
     * @param  array<string, mixed>  $keyParts
     * @param  callable(): array<string, mixed>  $resolver
     * @return array{payload: array<string, mixed>, version: string, etag: string, hit: bool}
     */
    private function remember(string $scope, array $keyParts, int $ttlSeconds, callable $resolver): array
    {
        $version = $this->currentVersion();

        if (! $this->enabled()) {
            $payload = $resolver();
            $payload['catalog_version'] = $version;

            return [
                'payload' => $payload,
                'version' => $version,
                'etag' => $this->makeEtag($payload, $version),
                'hit' => false,
            ];
        }

        $cacheKey = sprintf(
            'catalog:public:%s:%s:%s',
            $scope,
            $version,
            hash('sha256', json_encode($keyParts, JSON_THROW_ON_ERROR)),
        );

        $store = $this->store();
        $cached = $store->get($cacheKey);
        if (is_array($cached) && isset($cached['payload'], $cached['etag'], $cached['version'])) {
            return [
                'payload' => $cached['payload'],
                'version' => $cached['version'],
                'etag' => $cached['etag'],
                'hit' => true,
            ];
        }

        $payload = $resolver();
        $payload['catalog_version'] = $version;
        $etag = $this->makeEtag($payload, $version);

        $store->put($cacheKey, [
            'payload' => $payload,
            'version' => $version,
            'etag' => $etag,
        ], $ttlSeconds);

        return [
            'payload' => $payload,
            'version' => $version,
            'etag' => $etag,
            'hit' => false,
        ];
    }

    private function performBump(): void
    {
        $store = $this->store();
        $previous = $store->get(self::VERSION_KEY);
        $next = $this->computeDatabaseFingerprint();

        if (is_string($previous) && ($previous === $next || str_starts_with($previous, $next.'.'))) {
            $rev = (int) $store->get(self::REV_KEY, 0) + 1;
            $store->put(self::REV_KEY, $rev, (int) config('catalog_cache.version_ttl_seconds', 86400));
            $next = $next.'.'.$rev;
        }

        $store->put(self::VERSION_KEY, $next, (int) config('catalog_cache.version_ttl_seconds', 86400));
    }

    private function computeDatabaseFingerprint(): string
    {
        $products = DB::table('products')->selectRaw(
            'COUNT(*) as c, MAX(id) as max_id, MAX(updated_at) as max_u, MAX(deleted_at) as max_d, '
            .'COALESCE(SUM(sale_price), 0) as sp, COALESCE(SUM(old_price), 0) as op, '
            .'COALESCE(SUM(rental_price), 0) as rp, COALESCE(SUM(stock), 0) as st, '
            .'COALESCE(SUM(sold_count), 0) as sc, '
            .'COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) as act, '
            .'COALESCE(SUM(CASE WHEN is_featured = 1 THEN 1 ELSE 0 END), 0) as feat'
        )->first();

        $images = DB::table('product_images')->selectRaw('COUNT(*) as c, MAX(updated_at) as max_u')->first();
        $categories = DB::table('categories')->selectRaw(
            'COUNT(*) as c, MAX(updated_at) as max_u, COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) as act'
        )->first();
        $brands = DB::table('brands')->selectRaw(
            'COUNT(*) as c, MAX(updated_at) as max_u, COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) as act'
        )->first();

        $signature = json_encode([
            'p' => $products ? (array) $products : [],
            'i' => $images ? (array) $images : [],
            'c' => $categories ? (array) $categories : [],
            'b' => $brands ? (array) $brands : [],
        ], JSON_THROW_ON_ERROR);

        return 'cat-'.substr(hash('sha256', $signature), 0, 16);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function makeEtag(array $payload, string $version): string
    {
        $hash = substr(hash('sha256', $version.'|'.json_encode($payload, JSON_THROW_ON_ERROR)), 0, 24);

        return 'W/"'.$hash.'"';
    }

    private function etagMatches(string $headerValue, string $currentEtag): bool
    {
        if ($headerValue === '*') {
            return true;
        }
        $normalizedTarget = ltrim($currentEtag, 'W/');
        foreach (explode(',', $headerValue) as $candidate) {
            $trimmed = trim($candidate);
            if ($trimmed === $currentEtag || ltrim($trimmed, 'W/') === $normalizedTarget) {
                return true;
            }
        }

        return false;
    }

    private function store(): CacheRepository
    {
        $configured = config('catalog_cache.store');

        return is_string($configured) && $configured !== ''
            ? Cache::store($configured)
            : Cache::store();
    }
}
