<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Order;
use App\Models\Product;
use App\Models\SoftwareLicense;
use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwarePurchase;
use App\Models\User;
use Database\Seeders\AdminDashboardSeeder;
use Database\Seeders\PhotoBoothDesktopSeeder;
use Database\Seeders\VyartCatalogImportSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class CommerceTest extends TestCase
{
    use RefreshDatabase;

    public function test_product_creation_stores_webp_images_and_removes_them_if_the_product_cannot_be_created(): void
    {
        config(['filesystems.disks.r2_public.url' => 'https://assets.example.test']);
        $storage = Storage::fake('r2_public');
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $category = Product::factory()->create()->category_id;
        $data = [
            'name' => 'Camera with an image', 'slug' => 'camera-with-an-image', 'sku' => 'CAM-WEBP',
            'category_id' => $category, 'sale_price' => 1500000, 'is_active' => '1',
            'specifications' => json_encode(['Filter (ND)' => 'Built in'], JSON_THROW_ON_ERROR),
        ];

        $this->actingAs($admin)->post('/api/v1/admin/products', $data + ['image' => UploadedFile::fake()->image('camera.jpg', 900, 600)], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.specifications.Filter (ND)', 'Built in');
        $keys = $storage->allFiles('products');
        $this->assertCount(2, $keys);

        $this->post('/api/v1/admin/products', $data + ['image' => UploadedFile::fake()->image('second.jpg')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('sku');
        $this->assertSame($keys, $storage->allFiles('products'));
    }

    public function test_catalog_publish_stock_adjustment_and_r2_image_are_policy_protected(): void
    {
        config(['filesystems.disks.r2_public.url' => 'https://assets.example.test']);
        Storage::fake('r2_public');
        $customer = User::factory()->create();
        $this->seed(AdminDashboardSeeder::class);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = Product::factory()->create(['is_active' => false, 'stock' => 0]);
        $path = '/api/v1/admin/products/'.$product->id;

        $this->getJson('/api/v1/products')->assertJsonCount(0, 'data');
        $this->actingAs($customer)->patchJson($path, ['is_active' => true])->assertForbidden();
        $this->actingAs($admin)->patchJson($path, ['is_active' => true])->assertOk();
        $this->postJson($path.'/stock', ['delta' => -1, 'reason' => 'Test'])->assertUnprocessable();
        $this->postJson($path.'/stock', ['delta' => 3, 'reason' => 'Nhập hàng'])->assertOk()->assertJsonPath('data.stock', 3);

        $image = UploadedFile::fake()->image('image.png', 1800, 900);
        $uploaded = $this->post($path.'/images', ['image' => $image, 'primary' => '1'], ['Accept' => 'application/json'])->assertOk();
        $keys = Storage::disk('r2_public')->allFiles('products');
        $this->assertCount(2, $keys);
        foreach ($keys as $key) {
            $this->assertStringEndsWith('.webp', $key);
            $info = getimagesizefromstring(Storage::disk('r2_public')->get($key));
            $this->assertSame(IMAGETYPE_WEBP, $info[2]);
            $this->assertSame(str_ends_with($key, '-card.webp') ? 420 : 1440, $info[0]);
        }
        $this->assertStringEndsWith('-card.webp', $uploaded->json('data.img'));
        $this->assertStringEndsWith('-detail.webp', $uploaded->json('data.detail_img'));
        $uploaded->assertJsonPath('data.images.0.card_url', $uploaded->json('data.img'))
            ->assertJsonPath('data.images.0.url', $uploaded->json('data.detail_img'));
        $this->getJson($path.'/stock')->assertOk()->assertJsonPath('data.0.stock_after', 3);
        $this->getJson('/api/v1/products?sort=price-asc')->assertJsonPath('data.0.id', (string) $product->id);
    }

    public function test_product_image_upload_falls_back_to_local_public_storage_when_r2_keys_are_missing(): void
    {
        Storage::forgetDisk('r2_public');
        config([
            'filesystems.disks.r2_public.key' => null,
            'filesystems.disks.r2_public.secret' => null,
            'filesystems.disks.r2_public.bucket' => 'myfcam-product-images',
            'filesystems.disks.r2_public.endpoint' => 'https://example.r2.cloudflarestorage.com',
        ]);
        $publicDisk = Storage::fake('public');

        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $category = Product::factory()->create()->category_id;
        $data = [
            'name' => 'Camera local fallback',
            'slug' => 'camera-local-fallback',
            'sku' => 'CAM-LOCAL-FB',
            'category_id' => $category,
            'sale_price' => 2500000,
            'is_active' => '1',
        ];

        $created = $this->actingAs($admin)
            ->post('/api/v1/admin/products', $data + ['image' => UploadedFile::fake()->image('camera.jpg', 900, 600)], ['Accept' => 'application/json'])
            ->assertCreated();

        $keys = $publicDisk->allFiles('local/products/webp');
        $this->assertCount(2, $keys);

        $cardUrl = $created->json('data.img');
        $detailUrl = $created->json('data.detail_img');
        $this->assertStringContainsString('/api/v1/media/products/', $cardUrl);
        $this->assertStringEndsWith('-card.webp', $cardUrl);
        $this->assertStringEndsWith('-detail.webp', $detailUrl);

        $this->get(parse_url($cardUrl, PHP_URL_PATH))
            ->assertOk()
            ->assertHeader('Content-Type', 'image/webp');

        $productId = $created->json('data.id');
        $uploaded = $this->actingAs($admin)
            ->post('/api/v1/admin/products/'.$productId.'/images', [
                'image' => UploadedFile::fake()->image('second.png', 1200, 800),
                'primary' => '1',
            ], ['Accept' => 'application/json'])
            ->assertOk();

        $this->assertCount(4, $publicDisk->allFiles('local/products/webp'));
        $this->get(parse_url($uploaded->json('data.img'), PHP_URL_PATH))
            ->assertOk()
            ->assertHeader('Content-Type', 'image/webp');
    }

    public function test_product_creation_auto_generates_unique_sku_and_slug_and_shows_immediately_on_storefront(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $categoryId = Product::factory()->create(['is_active' => true, 'stock' => 2])->category_id;

        // Warm public storefront catalog cache first
        $this->getJson('/api/v1/products?sort=latest')->assertOk();

        $payload = [
            'name' => 'Máy ảnh Sony Alpha A7 IV',
            'category_id' => $categoryId,
            'sale_price' => 49990000,
            'stock' => 3,
            'is_active' => true,
            'is_featured' => true,
        ];

        $first = $this->actingAs($admin)->postJson('/api/v1/admin/products', $payload)->assertCreated();
        $this->assertSame('may-anh-sony-alpha-a7-iv', $first->json('data.slug'));
        $this->assertStringStartsWith('VY-', (string) $first->json('data.sku'));
        $this->assertSame(3, $first->json('data.stock'));
        $this->assertFalse($first->json('data.isOutOfStock'));

        // Creating a second product with the exact same name must still auto-generate a unique slug and SKU
        $second = $this->actingAs($admin)->postJson('/api/v1/admin/products', $payload)->assertCreated();
        $this->assertSame('may-anh-sony-alpha-a7-iv-2', $second->json('data.slug'));
        $this->assertNotSame($first->json('data.sku'), $second->json('data.sku'));

        // Storefront cache must invalidate immediately and return the newly created product at the top
        $this->getJson('/api/v1/products?sort=latest')
            ->assertOk()
            ->assertJsonPath('data.0.id', $second->json('data.id'))
            ->assertJsonPath('data.1.id', $first->json('data.id'));

        // Initial stock movement must be recorded in inventory history
        $this->actingAs($admin)
            ->getJson('/api/v1/admin/products/'.$first->json('data.id').'/stock')
            ->assertOk()
            ->assertJsonPath('data.0.delta', 3)
            ->assertJsonPath('data.0.stock_after', 3);
    }

    public function test_vyart_catalog_import_seeder_replaces_old_products_safely_even_with_existing_orders(): void
    {
        $buyer = User::factory()->create();
        $orderedOld = Product::factory()->create(['name' => 'Legacy Ordered Camera', 'stock' => 5, 'sale_price' => 1000000]);
        $unreferencedOld = Product::factory()->create(['name' => 'Legacy Unreferenced Camera', 'stock' => 2, 'sale_price' => 2000000]);

        $order = Order::query()->create([
            'user_id' => $buyer->id,
            'checkout_key' => (string) Str::uuid(),
            'code' => 'MFC-OLD-1',
            'status' => 'completed',
            'total_amount' => 1000000,
            'customer_info' => ['name' => 'Test'],
        ]);
        $order->items()->create([
            'product_id' => $orderedOld->id,
            'title' => $orderedOld->name,
            'collection_type' => 'products',
            'unit_price' => 1000000,
            'quantity' => 1,
        ]);

        $this->seed(VyartCatalogImportSeeder::class);

        $this->assertDatabaseMissing('products', ['id' => $unreferencedOld->id]);
        $this->assertSoftDeleted('products', ['id' => $orderedOld->id]);
        $this->assertSame(40, Product::query()->count());
        $this->assertSame(1, $order->items()->count());

        $cameras = $this->getJson('/api/v1/products?type=products&per_page=50')->assertOk();
        $accessories = $this->getJson('/api/v1/products?type=accessories&per_page=50')->assertOk();
        $this->assertSame(18, $cameras->json('meta.total'));
        $this->assertSame(22, $accessories->json('meta.total'));
        $this->assertGreaterThan(0, $cameras->json('data.0.availableStock'));
    }

    public function test_checkout_checks_price_locks_stock_deduplicates_and_restores_on_cancellation(): void
    {
        $first = User::factory()->create();
        $second = User::factory()->create();
        $product = Product::factory()->create(['sale_price' => 450000, 'stock' => 1]);
        $payload = $this->orderPayload($product);
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $this->actingAs($first)->postJson('/api/v1/orders', [
            ...$payload, 'items' => [['product_id' => $product->id, 'quantity' => 1, 'expected_price' => 1]],
        ], $key)->assertUnprocessable();
        $order = $this->postJson('/api/v1/orders', $payload, $key)->assertCreated()->assertJsonPath('data.totalAmount', 450000)->json('data');
        $this->postJson('/api/v1/orders', $payload, $key)->assertCreated()->assertJsonPath('data.id', $order['id']);
        $this->assertDatabaseCount('orders', 1);
        $this->assertSame(0, $product->refresh()->stock);
        $path = '/api/v1/orders/'.$order['id'];
        $this->actingAs($second)->getJson($path)->assertNotFound();
        $this->postJson('/api/v1/orders', $payload, $key)->assertUnprocessable();
        $this->actingAs($first)->postJson($path.'/cancel')->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(1, $product->refresh()->stock);
    }

    public function test_checkout_uses_an_owned_saved_address_and_the_server_discount(): void
    {
        config(['commerce.discounts' => ['PHOTO10' => ['type' => 'percent', 'value' => 10]]]);
        $buyer = User::factory()->create();
        $anotherBuyer = User::factory()->create();
        $addresses = '/api/v1/profile/addresses';
        $location = [
            'full_name' => 'Test Buyer', 'phone' => '0900000000', 'province' => 'Hà Nội',
            'ward' => 'Phường Test', 'street' => null, 'detail' => 'Số 3',
        ];
        $this->actingAs($buyer);
        $first = $this->postJson($addresses, $location)->assertCreated()->assertJsonPath('data.is_default', true)->json('data.id');
        $second = $this->postJson($addresses, array_replace($location, ['detail' => 'Số 9']))
            ->assertCreated()->assertJsonPath('data.is_default', false)->json('data.id');
        $this->putJson("$addresses/$second/default")->assertOk()->assertJsonPath('data.is_default', true);
        $this->getJson($addresses)->assertOk()->assertJsonPath('data.0.id', $second)->assertJsonPath('data.1.id', $first)
            ->assertJsonPath('data.1.is_default', false);
        $this->actingAs($anotherBuyer)->putJson("$addresses/$second/default")->assertNotFound();
        $this->getJson($addresses)->assertOk()->assertJsonCount(0, 'data');

        $product = Product::factory()->create(['sale_price' => 450000, 'stock' => 2]);
        $payload = [
            'method' => 'cod', 'shipping_address_id' => $second, 'discount_code' => 'photo10',
            'customer_info' => ['note' => 'Gọi trước khi giao'],
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'expected_price' => 450000]],
        ];
        $key = ['Idempotency-Key' => (string) Str::uuid()];
        $this->postJson('/api/v1/orders', $payload, $key)->assertNotFound();
        $this->actingAs($buyer);
        $this->postJson('/api/v1/checkout/discount', ['discount_code' => 'PHOTO10', 'subtotal' => 450000])
            ->assertOk()->assertJsonPath('data.amount', 45000);
        $this->postJson('/api/v1/orders', array_replace($payload, ['discount_code' => 'INVALID']), $key)
            ->assertUnprocessable()->assertJsonValidationErrors('discount_code');
        $order = $this->postJson('/api/v1/orders', $payload, $key)->assertCreated()
            ->assertJsonPath('data.customerInfo.address', 'Số 9, Phường Test, Hà Nội')
            ->assertJsonPath('data.discountCode', 'PHOTO10')->assertJsonPath('data.discountAmount', 45000)
            ->assertJsonPath('data.totalAmount', 405000)->assertJsonPath('data.payment.amount', 405000)->json('data.id');
        $this->postJson('/api/v1/orders', $payload, $key)->assertCreated()->assertJsonPath('data.id', $order);
        $this->assertDatabaseCount('orders', 1);
    }

    public function test_legacy_bank_proof_stays_private_and_does_not_mark_payment_paid(): void
    {
        Storage::fake('r2_private');
        $buyer = User::factory()->create();
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = Product::factory()->create(['stock' => 2]);
        $payload = $this->orderPayload($product);
        $id = $this->actingAs($buyer)->postJson('/api/v1/orders', $payload,
            ['Idempotency-Key' => (string) Str::uuid()])->assertCreated()->json('data.id');
        Order::findOrFail($id)->payment()->update(['method' => 'bank_transfer']);
        $order = '/api/v1/orders/'.$id;
        $adminOrder = '/api/v1/admin/orders/'.$id;
        $this->getJson($order.'/payment')->assertOk()->assertJsonPath('data.state', 'legacy')
            ->assertJsonPath('data.qr_url', null)->assertJsonMissingPath('data.account');
        $image = UploadedFile::fake()->createWithContent('proof.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII='));
        $this->post($order.'/payment/proofs', ['proof' => $image], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.payment.status', 'pending_verification');
        $this->assertDatabaseCount('purchase_emails', 0);
        $this->assertCount(1, Storage::disk('r2_private')->files('payment-proofs'));
        $this->patchJson($adminOrder.'/payment', ['status' => 'paid'])->assertForbidden();
        $this->actingAs($admin)->patchJson($adminOrder.'/payment', ['status' => 'paid'])
            ->assertOk()->assertJsonPath('data.payment.status', 'paid')->assertJsonPath('data.status', 'pending');
        $this->assertDatabaseHas('purchase_emails', ['kind' => 'order', 'source_id' => $id]);
    }

    public function test_an_expired_unpaid_checkout_releases_its_hold_once(): void
    {
        config(['commerce.order_hold_minutes' => 1]);
        $buyer = User::factory()->create();
        $product = Product::factory()->create(['stock' => 1]);
        $id = $this->actingAs($buyer)->postJson('/api/v1/orders', $this->orderPayload($product),
            ['Idempotency-Key' => (string) Str::uuid()])->assertCreated()->json('data.id');

        $this->travel(2)->minutes();
        $this->artisan('myfcam:expire-order-holds')->assertSuccessful();
        $this->artisan('myfcam:expire-order-holds')->assertSuccessful();
        $this->getJson('/api/v1/orders/'.$id)->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(1, $product->refresh()->stock);
        $this->assertDatabaseCount('inventory_movements', 2);
    }

    public function test_serial_tracked_units_can_be_sold_and_old_rental_routes_are_removed(): void
    {
        $customer = User::factory()->create();
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = Product::factory()->create(['sale_price' => 5000000, 'rental_price' => 500000]);
        $this->actingAs($admin)->postJson('/api/v1/admin/products/'.$product->id.'/units', ['serial' => 'CAM-01'])->assertCreated();

        $this->actingAs($customer)->getJson('/api/v1/rentals')->assertNotFound();
        $this->postJson('/api/v1/orders', $this->orderPayload($product), ['Idempotency-Key' => (string) Str::uuid()])->assertCreated();
        $this->assertDatabaseHas('inventory_units', ['product_id' => $product->id, 'serial' => 'CAM-01', 'status' => 'sale_reserved']);
    }

    public function test_software_access_requires_confirmed_payment_and_revocation_blocks_devices_and_downloads(): void
    {
        Storage::fake('r2_private');
        Storage::disk('r2_private')->buildTemporaryUrlsUsing(
            fn ($path) => 'https://downloads.example.test/'.rawurlencode($path),
        );
        $customer = User::factory()->create();
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = SoftwareProduct::create(['name' => 'MYFCam Booth', 'slug' => 'myfcam-booth', 'is_active' => true]);
        $plan = $product->plans()->create(['name' => 'Tháng', 'price' => 99000, 'kind' => 'monthly', 'duration_days' => 30]);
        $release = $product->releases()->create(['version' => '1.0', 'platform' => 'windows', 'object_key' => 'software/releases/installer.zip', 'is_published' => true]);
        $this->getJson('/api/v1/software')->assertOk()->assertJsonMissingPath('data.0.releases.0.object_key');
        $download = '/api/v1/downloads/software/'.$release->id;
        $this->actingAs($customer)->getJson($download)->assertForbidden();
        $this->getJson('/api/v1/downloads/software')->assertOk()->assertJsonCount(0, 'data');
        $id = $this->legacyPurchase($customer, $plan)->id;
        $this->getJson($download)->assertForbidden();
        $this->actingAs($admin)->postJson('/api/v1/admin/software/purchases/'.$id.'/verify')->assertOk();
        $this->actingAs($customer)->getJson($download)->assertOk();
        $this->getJson('/api/v1/downloads/software')->assertOk()
            ->assertJsonPath('data.0.id', $release->id)->assertJsonPath('data.0.product', $product->name);
        $this->assertDatabaseCount('software_downloads', 1);
        $license = $this->getJson('/api/v1/licenses')->assertOk()->json('data.0.id');
        $key = $this->postJson('/api/v1/licenses/'.$license.'/key')->assertOk()->json('data.key');
        $this->assertDatabaseHas('software_licenses', ['id' => $license, 'key_hash' => hash('sha256', $key)]);
        SoftwareLicense::findOrFail($license)->update(['device_limit' => 1]);
        $this->postJson('/api/v1/licenses/verify', ['key' => $key, 'device' => 'device-one'])
            ->assertOk()->assertJsonPath('data.valid', true);
        $this->postJson('/api/v1/licenses/verify', ['key' => $key, 'device' => 'device-two'])
            ->assertOk()->assertJsonPath('data.valid', true);
        $this->postJson('/api/v1/licenses/verify', ['key' => $key, 'device' => 'device-one'])
            ->assertOk()->assertJsonPath('data.valid', true);
        $this->assertDatabaseCount('software_activations', 2);
        $this->actingAs($admin)->postJson('/api/v1/admin/licenses/'.$license.'/revoke')->assertOk();
        $this->actingAs($customer)->getJson($download)->assertForbidden();
        $this->getJson('/api/v1/downloads/software')->assertOk()->assertJsonCount(0, 'data');
        $this->postJson('/api/v1/licenses/verify', ['key' => $key, 'device' => 'device-one'])
            ->assertOk()->assertJsonPath('data.valid', false);
    }

    public function test_desktop_credentials_are_owner_only_and_pin_requires_an_activated_device(): void
    {
        $owner = User::factory()->create();
        $outsider = User::factory()->create();
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = SoftwareProduct::create([
            'name' => 'Photo Booth Desktop', 'slug' => 'myfcam-photobooth-desktop', 'is_active' => true,
        ]);
        $plan = $product->plans()->create(['name' => 'Tháng', 'price' => 99000, 'kind' => 'monthly', 'duration_days' => 30]);
        $purchase = $this->legacyPurchase($owner, $plan)->id;
        $this->actingAs($owner);
        $confirmed = '/api/v1/software/purchases/'.$purchase.'/desktop-credentials';
        $desktopAdmin = '/api/v1/licenses/desktop-admin';
        $this->getJson($desktopAdmin)->assertOk()->assertJsonPath('data.available', false);
        $this->postJson($confirmed)->assertForbidden();
        $this->actingAs($admin)->postJson('/api/v1/admin/software/purchases/'.$purchase.'/verify')->assertOk();

        $details = $this->actingAs($owner)->postJson($confirmed)->assertOk()->assertJsonPath('data.pin', null)->json('data');
        $url = '/api/v1/licenses/'.$details['license_id'];
        $workspace = $this->getJson($desktopAdmin)->assertOk()->assertJsonPath('data.available', true)
            ->assertJsonMissingPath('data.key')->json('data.workspace');
        $this->assertMatchesRegularExpression('/^[a-f0-9]{24}$/', $workspace);
        $this->assertMatchesRegularExpression('/^MFC-[a-f0-9]{48}$/', $details['key']);
        $this->putJson($url.'/desktop-pin', ['pin' => '0621', 'pin_confirmation' => '0620'])->assertUnprocessable();
        $this->putJson($url.'/desktop-pin', ['pin' => '0621', 'pin_confirmation' => '0621'])->assertOk();
        $this->postJson($url.'/desktop-credentials')->assertOk()->assertJsonPath('data.pin', '0621')
            ->assertJsonPath('data.key', $details['key']);
        $this->actingAs($outsider)->postJson($url.'/desktop-credentials')->assertNotFound();
        $this->getJson($desktopAdmin)->assertOk()->assertJsonPath('data.available', false);
        $this->postJson($confirmed)->assertNotFound();

        $activation = ['key' => $details['key'], 'device' => 'test-booth-device'];
        $pin = '/api/v1/licenses/desktop-pin/verify';
        $this->postJson($pin, $activation + ['pin' => '0621'])->assertOk()->assertJsonPath('data.valid', false);
        $this->postJson('/api/v1/licenses/verify', $activation + ['workspace' => str_repeat('0', 24)])
            ->assertOk()->assertJsonPath('data.valid', false);
        $this->postJson('/api/v1/licenses/verify', $activation + ['workspace' => $workspace])->assertOk()->assertJsonPath('data.valid', true)
            ->assertJsonMissingPath('data.pin');
        $this->postJson($pin, $activation + ['pin' => '0621'])->assertOk()->assertJsonPath('data.valid', true)
            ->assertJsonMissingPath('data.pin');
        $this->postJson($pin, $activation + ['pin' => '0620'])->assertOk()->assertJsonPath('data.valid', false);
    }

    public function test_free_installer_download_requires_an_account_session(): void
    {
        Storage::fake('r2_private')->buildTemporaryUrlsUsing(
            fn ($path) => 'https://downloads.example.test/'.$path,
        );
        $product = SoftwareProduct::create(['name' => 'Photo Booth Desktop', 'slug' => 'photobooth-pro', 'is_active' => true]);
        $release = $product->releases()->create([
            'version' => '1.0.0', 'platform' => 'windows', 'object_key' => 'software/releases/installer.exe',
            'file_name' => 'installer.exe', 'is_public_free' => true, 'is_published' => true,
        ]);
        $download = '/api/v1/downloads/software/'.$release->id;
        $this->getJson($download)->assertUnauthorized();
        $user = $this->postJson('/api/v1/auth/register', [
            'name' => 'Khách MYFCam', 'email' => 'installer@example.test', 'password' => 'test-password',
            'password_confirmation' => 'test-password',
        ])->assertCreated()->json('data.id');
        $this->getJson($download)->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.url', 'https://downloads.example.test/software/releases/installer.exe');
        $this->assertDatabaseHas('software_downloads', ['user_id' => $user, 'software_release_id' => $release->id, 'software_license_id' => null]);
    }

    public function test_local_installer_uses_an_expiring_link_when_r2_credentials_are_unavailable(): void
    {
        $this->app->instance('env', 'local');
        config([
            'filesystems.disks.r2_private.key' => null,
            'filesystems.disks.r2_private.secret' => null,
        ]);
        $disk = Storage::fake('local');
        SoftwareProduct::create(['name' => 'Legacy Booth', 'slug' => 'legacy-booth', 'is_active' => true]);
        $this->seed(PhotoBoothDesktopSeeder::class);
        $product = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail();
        $plan = $product->plans()->where('kind', 'free')->firstOrFail();
        $this->getJson('/api/v1/software?slug='.$product->slug)->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.plans.0.price', 0);
        $this->getJson('/api/v1/downloads/software')->assertUnauthorized();
        $this->seed(AdminDashboardSeeder::class);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $releaseId = $this->actingAs($admin)->post('/api/v1/admin/software/'.$product->id.'/releases', [
            'version' => '1.0.0', 'platform' => 'windows', 'is_public_free' => false, 'is_published' => true,
            'installer' => UploadedFile::fake()->create('installer.zip', 2, 'application/zip'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
        $release = $product->releases()->findOrFail($releaseId);
        $disk->assertExists($release->object_key);

        $download = '/api/v1/downloads/software/'.$release->id;
        $this->getJson($download.'/file')->assertForbidden();
        $this->actingAs(User::factory()->create())->getJson($download)->assertForbidden();
        $this->postJson('/api/v1/software/purchases', ['plan_id' => $plan->id])->assertCreated()
            ->assertJsonPath('data.status', 'paid')->assertJsonPath('data.amount', 0);
        $licenseId = $this->getJson('/api/v1/licenses')->assertOk()->assertJsonPath('data.0.key_issued', true)->json('data.0.id');
        $key = $this->postJson('/api/v1/licenses/'.$licenseId.'/desktop-credentials')->assertOk()->json('data.key');
        $this->assertMatchesRegularExpression('/^MFC-[a-f0-9]{48}$/', $key);
        $this->getJson('/api/v1/downloads/software')->assertOk()->assertJsonPath('data.0.id', $release->id);
        $url = $this->getJson($download)->assertOk()->json('data.url');
        $this->get($url)->assertOk()->assertDownload('installer.zip');
        $this->travel(6)->minutes();
        $this->getJson($url)->assertForbidden();
    }

    public function test_admin_can_delete_unused_software_release_and_purge_orphaned_storage_files(): void
    {
        $localDisk = Storage::fake('local');
        $r2Disk = Storage::fake('r2_private');
        config([
            'filesystems.disks.r2_private.key' => 'test-r2-key',
            'filesystems.disks.r2_private.secret' => 'test-r2-secret',
            'filesystems.disks.r2_private.bucket' => 'myfcam-software-installers',
        ]);

        $this->seed(AdminDashboardSeeder::class);
        $this->seed(PhotoBoothDesktopSeeder::class);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $customer = User::factory()->create();
        $product = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail();

        $oldRelease = $product->releases()->create([
            'version' => '4.0.3',
            'platform' => 'windows',
            'object_key' => 'software/releases/old-403.exe',
            'file_name' => 'MYFCam-PhotoBooth-Setup-4.0.3-x64.exe',
            'is_public_free' => true,
            'is_published' => false,
        ]);
        $activeRelease = $product->releases()->create([
            'version' => '4.0.5',
            'platform' => 'windows',
            'object_key' => 'software/releases/active-405.exe',
            'file_name' => 'MYFCam-PhotoBooth-Setup-4.0.5-x64.exe',
            'is_public_free' => true,
            'is_published' => true,
        ]);

        $r2Disk->put($oldRelease->object_key, str_repeat('a', 1024));
        $r2Disk->put($activeRelease->object_key, str_repeat('b', 1024));
        $r2Disk->put('software/releases/orphan-unused.exe', str_repeat('c', 2048));
        $localDisk->put($oldRelease->object_key, str_repeat('a', 512));

        // Record a download row to ensure foreign-key restrictOnDelete is handled cleanly
        \App\Models\SoftwareDownload::create([
            'user_id' => $customer->id,
            'software_release_id' => $oldRelease->id,
            'software_license_id' => null,
        ]);

        // 1. Delete old release -> removes DB row, download rows, R2 object, and local copy
        $this->actingAs($admin)
            ->deleteJson('/api/v1/admin/software/releases/'.$oldRelease->id)
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('software_releases', ['id' => $oldRelease->id]);
        $this->assertDatabaseMissing('software_downloads', ['software_release_id' => $oldRelease->id]);
        $r2Disk->assertMissing($oldRelease->object_key);
        $localDisk->assertMissing($oldRelease->object_key);
        $r2Disk->assertExists($activeRelease->object_key);

        // 2. Purge orphaned R2 files -> removes orphan-unused.exe while preserving active-405.exe
        $this->actingAs($admin)
            ->postJson('/api/v1/admin/software/releases/purge-orphans')
            ->assertOk()
            ->assertJsonPath('data.deleted_count', 1)
            ->assertJsonPath('data.freed_bytes', 2048);

        $r2Disk->assertMissing('software/releases/orphan-unused.exe');
        $r2Disk->assertExists($activeRelease->object_key);
    }

    public function test_admin_can_upload_large_software_release_via_chunked_upload_to_r2(): void
    {
        $localDisk = Storage::fake('local');
        $r2Disk = Storage::fake('r2_private');
        config([
            'filesystems.disks.r2_private.key' => 'test-r2-key',
            'filesystems.disks.r2_private.secret' => 'test-r2-secret',
            'filesystems.disks.r2_private.bucket' => 'myfcam-software-installers',
        ]);

        $this->seed(AdminDashboardSeeder::class);
        $this->seed(PhotoBoothDesktopSeeder::class);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $product = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail();

        $part0 = str_repeat('A', 4096);
        $part1 = str_repeat('B', 4096);
        $part2 = str_repeat('C', 2048);
        $fullBytes = $part0.$part1.$part2;

        $uploadId = $this->actingAs($admin)->postJson('/api/v1/admin/software/'.$product->id.'/releases/chunks/init', [
            'version' => '4.0.5',
            'platform' => 'windows',
            'notes' => 'Bỏ bước chọn khung trước khi chụp',
            'is_public_free' => true,
            'is_published' => true,
            'file_name' => 'MYFCam-PhotoBooth-Setup-4.0.5-x64.exe',
            'total_size' => strlen($fullBytes),
            'total_chunks' => 3,
        ])->assertCreated()->json('data.upload_id');

        foreach ([$part0, $part1, $part2] as $index => $bytes) {
            $this->actingAs($admin)->post('/api/v1/admin/software/'.$product->id.'/releases/chunks/'.$uploadId, [
                'chunk_index' => $index,
                'chunk' => UploadedFile::fake()->createWithContent("chunk-{$index}.bin", $bytes),
            ], ['Accept' => 'application/json'])->assertOk();
        }

        $releaseId = $this->actingAs($admin)
            ->postJson('/api/v1/admin/software/'.$product->id.'/releases/chunks/'.$uploadId.'/complete')
            ->assertCreated()
            ->assertJsonPath('data.version', '4.0.5')
            ->json('data.id');

        $release = $product->releases()->findOrFail($releaseId);
        $r2Disk->assertExists($release->object_key);
        $this->assertSame($fullBytes, $r2Disk->get($release->object_key));
        $this->assertSame('MYFCam-PhotoBooth-Setup-4.0.5-x64.exe', $release->file_name);
        $localDisk->assertDirectoryEmpty('software/chunks');
    }

    public function test_admin_can_manage_multiple_software_plans_with_custom_benefits_and_public_catalog_lists_them(): void
    {
        $this->seed(PhotoBoothDesktopSeeder::class);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $customer = User::factory()->create();
        $desktop = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail();
        $legacy = SoftwareProduct::create(['name' => 'photoboothing', 'slug' => 'photoboothing', 'is_active' => true]);
        $legacyPlan = $legacy->plans()->create([
            'name' => 'Photobooth Legacy', 'kind' => 'monthly', 'price' => 250000, 'duration_days' => 30, 'device_limit' => 2, 'is_active' => true,
        ]);

        $this->actingAs($admin);
        $this->getJson('/api/v1/admin/software?slug=myfcam-photobooth-desktop')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $desktop->id);

        $starterId = $this->postJson('/api/v1/admin/software/plans', [
            'name' => 'Gói Starter',
            'description' => 'Phù hợp booth cá nhân',
            'kind' => 'monthly',
            'price' => 149000,
            'duration_days' => 30,
            'features' => ['Access token trong hồ sơ', '  ', 'Cập nhật khung mới hàng tháng'],
            'is_active' => true,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'Gói Starter')
            ->assertJsonPath('data.description', 'Phù hợp booth cá nhân')
            ->assertJsonPath('data.allow_photo_storage', true)
            ->assertJsonMissingPath('data.device_limit')
            ->assertJsonPath('data.features', ['Access token trong hồ sơ', 'Cập nhật khung mới hàng tháng'])
            ->json('data.id');

        $proId = $this->postJson('/api/v1/admin/software/plans', [
            'name' => 'Gói Studio Pro',
            'description' => 'Dành cho studio sự kiện',
            'kind' => 'monthly',
            'price' => 299000,
            'duration_days' => 30,
            'device_limit' => 5,
            'features' => ['5 máy chạy song song', 'Thanh toán SePay tự động'],
            'is_active' => true,
        ])->assertCreated()->json('data.id');

        $hiddenId = $this->postJson('/api/v1/admin/software/plans', [
            'name' => 'Gói Nội Bộ',
            'kind' => 'lifetime',
            'price' => 999000,
            'device_limit' => 10,
            'features' => ['Ẩn khỏi cửa hàng'],
            'is_active' => false,
        ])->assertCreated()->json('data.id');

        $this->patchJson('/api/v1/admin/software/plans/'.$legacyPlan->id, [
            'name' => 'Photobooth Pro',
            'description' => 'Chuyển về trang chính',
            'kind' => 'monthly',
            'price' => 200000,
            'duration_days' => 30,
            'features' => ['Hiển thị trên /software', 'Tự sinh mã access token'],
            'is_active' => true,
            'target_product_id' => $desktop->id,
        ])->assertOk()->assertJsonPath('data.name', 'Photobooth Pro');

        $desktop->plans()->where('kind', 'free')->firstOrFail()->update([
            'features' => ['Kích hoạt tối đa 1 thiết bị', 'Kích hoạt 1 thiết bị', 'Nhận mã miễn phí'],
        ]);

        $publicPlans = $this->getJson('/api/v1/software?slug=myfcam-photobooth-desktop')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->json('data.0.plans');

        $this->assertSame(
            ['Gói dùng thử', 'Gói 1 tháng', 'Gói 1 năm', 'Gói Starter', 'Photobooth Pro', 'Gói Studio Pro'],
            array_column($publicPlans, 'name'),
        );
        $this->assertSame([0, 10000, 100000, 149000, 200000, 299000], array_column($publicPlans, 'price'));
        $this->assertSame(['Nhận mã miễn phí'], $publicPlans[0]['features']);
        $this->assertSame(['Access token trong hồ sơ', 'Cập nhật khung mới hàng tháng'], $publicPlans[3]['features']);
        $this->assertSame('Chuyển về trang chính', $publicPlans[4]['description']);

        $this->deleteJson('/api/v1/admin/software/plans/'.$hiddenId)->assertOk();
        $this->assertDatabaseMissing('software_plans', ['id' => $hiddenId]);

        $this->legacyPurchase($customer, SoftwarePlan::findOrFail($starterId));
        $this->deleteJson('/api/v1/admin/software/plans/'.$starterId)->assertConflict();
        $this->assertDatabaseHas('software_plans', ['id' => $starterId]);
        $this->assertDatabaseHas('software_plans', ['id' => $proId]);
    }

    public function test_legacy_software_plan_put_updates_the_same_plan_and_validates_optional_copy(): void
    {
        $this->seed(PhotoBoothDesktopSeeder::class);
        $this->actingAs(User::factory()->create(['role' => UserRole::Admin]));
        $desktop = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail();
        $plan = $desktop->plans()->where('kind', 'monthly')->sole();
        $body = [
            'name' => $plan->name, 'kind' => $plan->kind, 'price' => $plan->price,
            'duration_days' => $plan->duration_days, 'device_limit' => $plan->device_limit, 'is_active' => true,
        ];
        $path = '/api/v1/admin/software/'.$desktop->id.'/plans';

        $this->putJson($path, $body)->assertOk()->assertJsonPath('data.id', $plan->id);
        $this->putJson($path, $body)->assertOk()->assertJsonPath('data.features', $plan->features);
        $this->assertDatabaseCount('software_plans', 3);
        $this->postJson('/api/v1/admin/software/plans', $body + ['description' => [], 'features' => [[]]])
            ->assertUnprocessable()->assertJsonValidationErrors(['description', 'features.0']);
    }

    private function orderPayload(Product $product): array
    {
        return [
            'method' => 'cod',
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'expected_price' => $product->sale_price]],
            'customer_info' => ['fullName' => 'Khách', 'phone' => '0123456789', 'address' => 'Địa chỉ kiểm thử'],
        ];
    }

    private function legacyPurchase(User $buyer, SoftwarePlan $plan): SoftwarePurchase
    {
        return SoftwarePurchase::create([
            'user_id' => $buyer->id, 'software_plan_id' => $plan->id, 'code' => 'SW-'.Str::upper(Str::random(18)),
            'amount' => $plan->price, 'status' => 'unpaid', 'kind' => $plan->kind,
            'duration_days' => $plan->duration_days, 'device_limit' => $plan->device_limit ?? 1,
        ]);
    }
}
