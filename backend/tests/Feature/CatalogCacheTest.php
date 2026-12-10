<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class CatalogCacheTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_list_and_detail_serve_from_cache_without_extra_queries_and_support_etag_304(): void
    {
        $product = Product::factory()->create(['name' => 'Canon EOS R6 II', 'sale_price' => 45000000, 'stock' => 5]);

        $first = $this->getJson('/api/v1/products?type=products&sort=latest&page=1&per_page=16')
            ->assertOk()
            ->assertHeader('X-Catalog-Cache', 'MISS');

        $version = $first->headers->get('X-Catalog-Version');
        $etag = $first->headers->get('ETag');
        $this->assertNotEmpty($version);
        $this->assertNotEmpty($etag);
        $this->assertSame($version, $first->json('catalog_version'));

        // Parameter order normalized -> same cache HIT, zero DB queries
        DB::enableQueryLog();
        DB::flushQueryLog();
        $second = $this->getJson('/api/v1/products?per_page=16&page=1&sort=latest&type=products')
            ->assertOk()
            ->assertHeader('X-Catalog-Cache', 'HIT')
            ->assertHeader('X-Catalog-Version', $version);
        $this->assertCount(0, DB::getQueryLog());
        $this->assertSame($etag, $second->headers->get('ETag'));

        // Conditional ETag -> 304 Not Modified
        $this->withHeader('If-None-Match', $etag)
            ->getJson('/api/v1/products?type=products&sort=latest&page=1&per_page=16')
            ->assertStatus(304)
            ->assertHeader('ETag', $etag)
            ->assertHeader('X-Catalog-Version', $version);

        // Detail cache MISS -> HIT with 0 DB queries
        $detailMiss = $this->getJson('/api/v1/products/'.$product->id.'?type=products')
            ->assertOk()
            ->assertHeader('X-Catalog-Cache', 'MISS')
            ->assertJsonPath('data.title', 'Canon EOS R6 II');

        DB::flushQueryLog();
        $this->getJson('/api/v1/products/'.$product->id.'?type=products')
            ->assertOk()
            ->assertHeader('X-Catalog-Cache', 'HIT')
            ->assertHeader('ETag', $detailMiss->headers->get('ETag'));
        $this->assertCount(0, DB::getQueryLog());
    }

    public function test_cache_keys_isolate_filters_sorting_search_and_pagination(): void
    {
        $brandA = Brand::factory()->create(['name' => 'Canon']);
        $brandB = Brand::factory()->create(['name' => 'Sony']);
        $cat = Category::factory()->create(['collection_type' => 'products', 'is_active' => true]);

        Product::factory()->create([
            'category_id' => $cat->id,
            'brand_id' => $brandA->id,
            'name' => 'Canon R8',
            'sale_price' => 25000000,
            'old_price' => 30000000,
            'stock' => 4,
            'is_featured' => true,
        ]);
        Product::factory()->create([
            'category_id' => $cat->id,
            'brand_id' => $brandB->id,
            'name' => 'Sony A7 IV',
            'sale_price' => 50000000,
            'old_price' => null,
            'stock' => 2,
            'is_featured' => false,
        ]);

        $this->getJson('/api/v1/products?type=products&sort=price-asc&page=1&per_page=16')
            ->assertOk()
            ->assertJsonPath('data.0.title', 'Canon R8');

        $this->getJson('/api/v1/products?type=products&sort=price-desc&page=1&per_page=16')
            ->assertOk()
            ->assertHeader('X-Catalog-Cache', 'MISS')
            ->assertJsonPath('data.0.title', 'Sony A7 IV');

        $this->getJson('/api/v1/products?type=products&brand_id='.$brandB->id)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Sony A7 IV');

        $this->getJson('/api/v1/products?type=products&q=Canon')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Canon R8');

        $this->getJson('/api/v1/products?type=products&on_sale=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Canon R8');

        $this->getJson('/api/v1/products?type=products&page=1&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.last_page', 2);

        $this->getJson('/api/v1/products?type=products&page=2&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.current_page', 2);
    }

    public function test_version_endpoint_is_not_cached_and_stable_across_server_cache_flush_without_db_change(): void
    {
        Product::factory()->create(['stock' => 3]);

        $v1 = $this->getJson('/api/v1/products/version')
            ->assertOk()
            ->assertHeader('Pragma', 'no-cache');
        $this->assertStringContainsString('no-store', (string) $v1->headers->get('Cache-Control'));
        $version1 = $v1->json('data.version');

        // Clearing server cache without any DB mutation must produce the same version (no false update toast)
        Cache::flush();
        $v2 = $this->getJson('/api/v1/products/version')->assertOk();
        $this->assertSame($version1, $v2->json('data.version'));
    }

    public function test_catalog_mutations_and_order_flows_invalidate_list_detail_and_version(): void
    {
        config(['filesystems.disks.r2_public.url' => 'https://assets.example.test']);
        Storage::fake('r2_public');
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $buyer = User::factory()->create(['role' => UserRole::Customer]);
        $product = Product::factory()->create([
            'name' => 'Fujifilm X-T5',
            'sale_price' => 38000000,
            'stock' => 2,
            'is_active' => true,
        ]);

        // Warm caches
        $initialList = $this->getJson('/api/v1/products?type=products')->assertOk();
        $initialDetail = $this->getJson('/api/v1/products/'.$product->id.'?type=products')->assertOk();
        $v0 = $initialList->json('catalog_version');
        $this->assertSame($v0, $initialDetail->json('catalog_version'));

        // 1. Admin updates name & price -> version bumps, fresh data served immediately
        $this->actingAs($admin)->patchJson('/api/v1/admin/products/'.$product->id, [
            'name' => 'Fujifilm X-T5 Body',
            'sale_price' => 36500000,
        ])->assertOk();

        $afterEdit = $this->getJson('/api/v1/products?type=products')->assertOk()
            ->assertHeader('X-Catalog-Cache', 'MISS')
            ->assertJsonPath('data.0.title', 'Fujifilm X-T5 Body')
            ->assertJsonPath('data.0.currentPrice', 36500000);
        $v1 = $afterEdit->json('catalog_version');
        $this->assertNotSame($v0, $v1);

        $this->getJson('/api/v1/products/'.$product->id.'?type=products')->assertOk()
            ->assertHeader('X-Catalog-Cache', 'MISS')
            ->assertJsonPath('data.currentPrice', 36500000);

        // 2. Admin uploads product image -> version bumps
        $this->actingAs($admin)->post('/api/v1/admin/products/'.$product->id.'/images', [
            'image' => UploadedFile::fake()->image('xt5.png', 1000, 1000),
            'primary' => '1',
        ], ['Accept' => 'application/json'])->assertOk();
        $v2 = $this->getJson('/api/v1/products/version')->assertOk()->json('data.version');
        $this->assertNotSame($v1, $v2);

        // 3. Customer places order consuming all remaining stock (2 -> 0) -> version bumps & hidden from sale list
        $order = $this->actingAs($buyer)->postJson('/api/v1/orders', [
            'method' => 'cod',
            'customer_info' => ['fullName' => 'Khach Hang', 'phone' => '0901234567', 'address' => 'HN'],
            'items' => [['product_id' => $product->id, 'quantity' => 2, 'expected_price' => 36500000]],
        ], ['Idempotency-Key' => (string) Str::uuid()])->assertCreated()->json('data');

        $afterCheckout = $this->getJson('/api/v1/products?type=products')->assertOk()
            ->assertJsonCount(0, 'data');
        $v3 = $afterCheckout->json('catalog_version');
        $this->assertNotSame($v2, $v3);

        // 4. Customer cancels order -> stock restored (0 -> 2), product reappears immediately
        $this->actingAs($buyer)->postJson('/api/v1/orders/'.$order['id'].'/cancel')->assertOk();
        $afterCancel = $this->getJson('/api/v1/products?type=products')->assertOk()
            ->assertJsonCount(1, 'data');
        $v4 = $afterCancel->json('catalog_version');
        $this->assertNotSame($v3, $v4);

        // 5. Admin hides product -> removed from public list immediately
        $this->actingAs($admin)->patchJson('/api/v1/admin/products/'.$product->id, ['is_active' => false])->assertOk();
        $afterHide = $this->getJson('/api/v1/products?type=products')->assertOk()
            ->assertJsonCount(0, 'data');
        $this->assertNotSame($v4, $afterHide->json('catalog_version'));
    }

    public function test_rolled_back_update_does_not_block_the_next_catalog_invalidation(): void
    {
        $product = Product::factory()->create(['name' => 'Original camera']);
        $url = '/api/v1/products/'.$product->id;
        $original = $this->getJson($url)->assertOk()->json('catalog_version');

        DB::beginTransaction();
        DB::transaction(fn () => $product->update(['name' => 'Rolled back camera']));
        DB::rollBack();

        $this->getJson($url)->assertOk()
            ->assertJsonPath('catalog_version', $original)
            ->assertJsonPath('data.title', 'Original camera');

        DB::transaction(fn () => $product->refresh()->update(['name' => 'Updated camera']));

        $updated = $this->getJson($url)->assertOk()
            ->assertHeader('X-Catalog-Cache', 'MISS')
            ->assertJsonPath('data.title', 'Updated camera');
        $this->assertNotSame($original, $updated->json('catalog_version'));
    }

    public function test_shared_public_cache_never_leaks_admin_only_stock_fields(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = Product::factory()->create(['stock' => 9, 'low_stock_threshold' => 2]);

        // Admin requests public endpoint first to populate shared cache
        $publicAsAdmin = $this->actingAs($admin)->getJson('/api/v1/products?type=products')->assertOk();
        $this->assertArrayNotHasKey('stock', $publicAsAdmin->json('data.0'));
        $this->assertArrayNotHasKey('low_stock_threshold', $publicAsAdmin->json('data.0'));

        $detailAsAdmin = $this->actingAs($admin)->getJson('/api/v1/products/'.$product->id.'?type=products')->assertOk();
        $this->assertArrayNotHasKey('stock', $detailAsAdmin->json('data'));

        // Admin endpoint still includes private inventory fields
        $adminList = $this->actingAs($admin)->getJson('/api/v1/admin/products')->assertOk();
        $this->assertSame(9, $adminList->json('data.0.stock'));
    }
}
