<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Product;
use App\Models\PurchaseEmail;
use App\Models\SepayConnection;
use App\Models\SepayIntent;
use App\Models\SoftwareLicense;
use App\Models\SoftwareProduct;
use App\Models\SoftwarePurchase;
use App\Models\User;
use App\Notifications\AccountEmailVerificationNotification;
use App\Notifications\PaymentConfigurationNotification;
use App\Services\Payments\SepayFulfillmentService;
use App\Services\Software\LicenseService;
use Database\Seeders\PhotoBoothDesktopSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class SepayPaymentTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'a-long-test-password';

    private const BRIDGE = 'test-bridge-only-not-a-production-secret';

    protected function setUp(): void
    {
        parent::setUp();
        config(['sepay.enabled' => true, 'sepay.mode' => 'live', 'sepay.booth_bridge_secret' => self::BRIDGE]);
        config([
            'services.resend.key' => 'payment-test-key',
            'services.resend.purchase_from_address' => 'donhang@mailer.example.test',
            'services.resend.order_template' => 'invoice-paid',
            'services.resend.software_template' => 'payment-confirmation',
            'app.frontend_url' => 'https://myfcam.example.test',
        ]);
        $this->freezeSecond();
        Notification::fake();
        Http::preventStrayRequests();
    }

    public function test_checkout_disables_bank_transfers_until_sepay_is_activated_even_with_legacy_bank_settings(): void
    {
        config(['commerce.bank' => ['name' => 'Test Bank', 'account' => '123456', 'holder' => 'Test Merchant']]);
        $buyer = $this->user();
        $this->as($buyer);
        $this->getJson('/api/v1/payments/options')->assertOk()
            ->assertJsonPath('data.bank_transfer', false)->assertJsonPath('data.cod', true);

        $product = Product::factory()->create(['sale_price' => 35000, 'stock' => 2]);
        $this->postJson('/api/v1/orders', [
            'method' => 'bank_transfer',
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'expected_price' => 35000]],
            'customer_info' => ['fullName' => 'Test', 'phone' => '0123456789', 'address' => 'Test'],
        ], ['Idempotency-Key' => (string) Str::uuid()])->assertUnprocessable()->assertJsonValidationErrors('method');
        $this->assertDatabaseCount('orders', 0);
        $this->assertSame(2, $product->refresh()->stock);

        $this->seed(PhotoBoothDesktopSeeder::class);
        $plan = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail()->plans()->create([
            'kind' => 'monthly', 'name' => 'Tháng', 'price' => 90000, 'duration_days' => 30, 'device_limit' => 2, 'is_active' => true,
        ]);
        $this->postJson('/api/v1/software/purchases', ['plan_id' => $plan->id, 'checkout_key' => (string) Str::uuid()])
            ->assertServiceUnavailable();
        $this->assertDatabaseCount('software_purchases', 0);
        $this->assertDatabaseCount('sepay_intents', 0);
    }

    public function test_admin_can_verify_email_from_sepay_settings_without_resetting_password(): void
    {
        $path = '/api/v1/sepay/platform/settings';
        $admin = User::factory()->unverified()->create(['role' => UserRole::Admin, 'password' => self::PASSWORD]);
        $this->postJson($path.'/send-email-code')->assertUnauthorized();
        $this->as($this->user());
        $this->postJson($path.'/send-email-code')->assertForbidden();
        Notification::assertNothingSent();

        $this->as($admin);
        $this->getJson($path)->assertOk()
            ->assertJsonPath('data.verified_email', false)
            ->assertJsonPath('data.verification_email', $admin->email);
        $this->postJson($path.'/send-email-code')->assertOk();
        $notification = Notification::sent($admin, AccountEmailVerificationNotification::class)->sole();
        $wrong = $notification->code === '000000' ? '000001' : '000000';
        $this->postJson($path.'/send-email-code')->assertTooManyRequests();
        $this->postJson($path.'/verify-email-code', ['code' => $wrong])->assertUnprocessable();
        $this->assertNull($admin->fresh()->email_verified_at);
        $this->travel(11)->minutes();
        $this->postJson($path.'/verify-email-code', ['code' => $notification->code])->assertUnprocessable();

        $this->postJson($path.'/send-email-code')->assertOk();
        $code = Notification::sent($admin, AccountEmailVerificationNotification::class)->last()->code;
        $this->postJson($path.'/verify-email-code', ['code' => $code])->assertOk()
            ->assertJsonPath('data.verified_email', true)
            ->assertJsonPath('data.verification_email', null);
        $this->assertNotNull($admin->fresh()->email_verified_at);
        $this->assertSame($admin->password, $admin->fresh()->password);
        $this->assertDatabaseCount('password_reset_codes', 0);
        $this->getJson($path)->assertOk()->assertJsonPath('data.verified_email', true);
    }

    public function test_platform_webhook_pays_the_right_buyer_once_and_worker_recovers(): void
    {
        $admin = $this->user(UserRole::Admin);
        $buyer = $this->user();
        $this->as($admin);
        $platform = $this->activate('platform', $admin, '00001111');
        $this->seed(PhotoBoothDesktopSeeder::class);
        $plan = SoftwareProduct::where('slug', 'myfcam-photobooth-desktop')->firstOrFail()->plans()->create([
            'kind' => 'monthly', 'name' => 'Tháng', 'price' => 90000, 'duration_days' => 30, 'device_limit' => 2, 'is_active' => true,
        ]);
        $this->as($buyer);
        $path = '/api/v1/software/purchases';
        $key = (string) Str::uuid();
        $id = $this->postJson($path, ['plan_id' => $plan->id, 'checkout_key' => $key])->assertCreated()->json('data.id');
        $this->postJson($path, ['plan_id' => $plan->id, 'checkout_key' => $key])->assertOk()->assertJsonPath('data.id', $id);
        $secondKey = (string) Str::uuid();
        $this->postJson($path, ['plan_id' => $plan->id, 'checkout_key' => $secondKey])->assertOk()->assertJsonPath('data.id', $id);
        $otherPlan = DB::table('software_plans')->where('kind', 'free')->value('id');
        $this->postJson($path, ['plan_id' => $otherPlan, 'checkout_key' => $key])->assertConflict();
        $this->postJson($path, ['plan_id' => $otherPlan, 'checkout_key' => $secondKey])->assertConflict();
        $intent = SepayIntent::firstOrFail();
        $this->assertTrue($intent->expires_at->equalTo($intent->created_at->copy()->addMinutes(5)));
        $this->assertSame('00001111', $intent->recipient['account']);
        $this->assertSame('platform', $intent->scope_id);
        $this->assertSame($buyer->id, $intent->buyer_id);

        $payload = $this->payload($intent, 91);
        $this->hook($platform, $payload, test: true)->assertOk();
        $this->hook($platform, $payload, key: $platform['test_secret'])->assertUnauthorized();
        $this->hook($platform, $payload, tamper: true)->assertUnauthorized();
        $this->hook($platform, $payload, timestamp: now()->timestamp - 301)->assertUnauthorized();
        $this->hook($platform, array_replace($payload, ['id' => 0]))->assertOk();
        $this->hook($platform, array_replace($payload, ['accountNumber' => '00112233']))->assertOk();
        $this->hook($platform, array_replace($payload, ['gateway' => 'BIDV']))->assertOk();
        $this->hook($platform, array_replace($payload, ['code' => 'MFC000000000000']))->assertOk();
        $this->seed(PhotoBoothDesktopSeeder::class);
        $boothOwner = $this->user();
        $this->workspace($boothOwner);
        $this->as($boothOwner);
        $booth = $this->activate('booth', $boothOwner, '00001111');
        $this->hook($booth, $payload)->assertOk();
        $this->assertDatabaseCount('sepay_receipts', 0);
        $this->assertDatabaseMissing('software_licenses', ['user_id' => $buyer->id]);
        $this->hook($platform, $payload)->assertOk();
        $this->hook($platform, $payload)->assertOk();
        $this->hook($platform, $this->payload($intent, 92))->assertOk();
        $this->assertDatabaseCount('sepay_receipts', 2);
        $this->assertDatabaseHas('sepay_receipts', ['transaction_id' => '92', 'status' => 'repeat_payment']);
        $this->assertSame('received', $intent->refresh()->state);
        $this->assertStringNotContainsString('private-payer', json_encode(DB::table('sepay_receipts')->get()));
        $this->assertStringNotContainsString('987654321', json_encode(DB::table('sepay_receipts')->get()));

        $this->as($admin);
        $purchases = $this->getJson('/api/v1/admin/software/purchases')->assertOk()->json('data');
        $this->assertTrue(collect($purchases)->firstWhere('id', $id)['sepay']);
        $this->postJson('/api/v1/admin/software/purchases/'.$id.'/verify')->assertConflict();
        $licenses = $this->app->make(LicenseService::class);
        $mock = \Mockery::mock(LicenseService::class);
        $mock->shouldReceive('completeSepayPurchase')->once()->andThrow(new \RuntimeException('test failure'));
        $this->app->instance(LicenseService::class, $mock);
        $this->assertSame(0, app(SepayFulfillmentService::class)->process());
        $this->assertSame('received', $intent->refresh()->state);
        $this->assertSame(1, $intent->attempts);
        $this->assertDatabaseMissing('software_licenses', ['user_id' => $buyer->id]);
        $this->assertDatabaseCount('purchase_emails', 0);
        $this->app->instance(LicenseService::class, $licenses);
        $this->travel(3)->minutes();
        $this->assertSame(1, app(SepayFulfillmentService::class)->process());
        $this->assertSame(0, app(SepayFulfillmentService::class)->process());
        $this->assertSame('paid', SoftwarePurchase::findOrFail($id)->status);
        $this->assertSame(1, SoftwareLicense::where('user_id', $buyer->id)->count());
        $this->assertSame('paid', $intent->refresh()->state);

        $license = SoftwareLicense::where('user_id', $buyer->id)->sole();
        $email = PurchaseEmail::sole();
        $this->assertSame('software', $email->kind);
        $this->assertSame($buyer->email, $email->message['recipient']);
        $this->assertSame($license->desktop_access_key, $email->message['details']['key']);
        $this->assertStringNotContainsString($license->desktop_access_key, $email->getRawOriginal('message'));
        Http::fake(['https://api.resend.com/emails' => Http::response(['id' => 'software-test-delivery'])]);
        $this->artisan('myfcam:purchase-emails')->assertSuccessful();
        $sent = Http::recorded()->sole()[0]->data();
        $this->assertSame([$buyer->email], $sent['to']);
        $this->assertArrayNotHasKey('html', $sent);
        $this->assertArrayNotHasKey('text', $sent);
        $this->assertSame('payment-confirmation', $sent['template']['id']);
        $this->assertSame([
            'ORDER_CODE' => SoftwarePurchase::findOrFail($id)->code,
            'AMOUNT' => '90.000 ₫',
            'CUSTOMER_NAME' => e($buyer->name),
            'SOFTWARE_NAME' => 'MYFCam Photo Booth Desktop',
            'PLAN_NAME' => 'Tháng',
            'DEVICE_LIMIT' => 'Không giới hạn',
            'EXPIRES_AT' => $license->expires_at->copy()->timezone('Asia/Ho_Chi_Minh')->format('d/m/Y'),
            'ACCESS_KEY' => $license->desktop_access_key,
        ], $sent['template']['variables']);
        $this->assertSame('software-test-delivery', $email->refresh()->provider_id);
        $this->assertNull($email->message);
    }

    public function test_booth_checkout_is_isolated_and_rotation_preserves_existing_orders(): void
    {
        $this->seed(PhotoBoothDesktopSeeder::class);
        $a = $this->user();
        $b = $this->user();
        [$workspaceA, $keyA] = $this->workspace($a);
        [$workspaceB, $keyB] = $this->workspace($b);
        $this->as($a);
        $this->getJson('/api/v1/sepay/platform/settings')->assertForbidden();
        $connectionA = $this->activate('booth', $a, '00001111', 'VA0001');
        $this->as($b);
        $this->getJson('/api/v1/sepay/booth/settings')->assertOk()->assertJsonPath('data.active', null);
        $connectionB = $this->activate('booth', $b, '00002222');
        $this->as($a);
        $this->postJson('/api/v1/sepay/booth/settings/pause', [
            'version' => $connectionB['connection']['version'], 'password' => self::PASSWORD,
        ])->assertConflict();
        $order = 'PBABCDEFGHIJK1';
        $path = '/api/v1/sepay/internal/booth';
        $body = ['workspace' => $workspaceA, 'license_key' => $keyA, 'operation' => 'create',
            'order' => $order, 'label' => 'Photo Booth', 'amount' => 35000];
        $this->postJson($path, $body)->assertForbidden();
        $headers = ['Authorization' => 'Bearer '.self::BRIDGE];
        $this->postJson($path, array_replace($body, ['workspace' => $workspaceB]), $headers)->assertForbidden();
        $this->postJson($path, $body, $headers)->assertOk()->assertJsonPath('data.account', 'VA0001');
        $this->postJson($path, array_replace($body, ['workspace' => $workspaceB, 'license_key' => $keyB]), $headers)
            ->assertOk()->assertJsonPath('data.account', '00002222');
        $this->postJson($path, array_replace($body, ['amount' => 40000]), $headers)->assertConflict();
        $intentA = SepayIntent::where('scope_id', 'booth:'.$workspaceA)->firstOrFail();
        $this->hook($connectionB, $this->payload($intentA, 10))->assertOk();
        $this->hook($connectionA, array_replace($this->payload($intentA, 10), ['subAccount' => 'VAOTHER']))->assertOk();
        $this->assertDatabaseCount('sepay_receipts', 0);
        $this->travel(62)->seconds();
        $rotated = $this->activate('booth', $a, '00003333');
        $this->postJson($path, $body, $headers)->assertOk()
            ->assertJsonPath('data.account', 'VA0001')->assertJsonPath('data.reference', $intentA->code);
        $this->postJson($path, array_replace($body, ['order' => 'PBABCDEFGHIJK2']), $headers)->assertOk()
            ->assertJsonPath('data.account', '00003333');
        $this->hook($rotated, $this->payload($intentA, 11))->assertOk();
        $this->hook($connectionA, $this->payload($intentA, 11))->assertOk();
        $this->postJson($path, array_replace($body, ['operation' => 'view']), $headers)->assertOk()->assertJsonPath('data.state', 'paid');
        $this->assertDatabaseCount('sepay_receipts', 1);
        $this->getJson('/api/v1/sepay/booth/orders')->assertOk()->assertJsonCount(2, 'data');
        $this->as($b);
        $this->getJson('/api/v1/sepay/booth/orders')->assertOk()->assertJsonCount(1, 'data');
        $this->as($a);
        $this->postJson('/api/v1/sepay/booth/settings/revoke', [
            'version' => $connectionA['connection']['version'], 'password' => self::PASSWORD, 'confirm_revoke' => true,
        ])->assertOk();
        $this->hook($connectionA, $this->payload($intentA, 12))->assertForbidden();
        $this->assertDatabaseCount('sepay_receipts', 1);
    }

    public function test_checkout_expires_the_qr_after_five_minutes_and_accepts_an_on_time_transfer_reported_later(): void
    {
        $admin = $this->user(UserRole::Admin);
        $this->as($admin);
        $platform = $this->activate('platform', $admin, '00001111');
        $this->as($this->user());
        $product = Product::factory()->create(['sale_price' => 35000, 'stock' => 3]);
        $body = [
            'method' => 'bank_transfer',
            'items' => [['product_id' => $product->id, 'quantity' => 1, 'expected_price' => 35000]],
            'customer_info' => ['fullName' => 'Test', 'phone' => '0123456789', 'address' => 'Test'],
        ];
        $onTime = $this->postJson('/api/v1/orders', $body, ['Idempotency-Key' => (string) Str::uuid()])
            ->assertCreated()->json('data.id');
        $late = $this->postJson('/api/v1/orders', $body, ['Idempotency-Key' => (string) Str::uuid()])
            ->assertCreated()->json('data.id');
        $intent = SepayIntent::where('source', (string) $onTime)->firstOrFail();
        $lateIntent = SepayIntent::where('source', (string) $late)->firstOrFail();
        $this->assertTrue($intent->expires_at->equalTo($intent->created_at->copy()->addMinutes(5)));
        $this->assertNotSame($intent->code, $lateIntent->code);

        $this->travel(299)->seconds();
        $path = "/api/v1/orders/{$onTime}/payment";
        $instructions = $this->getJson($path)->assertOk()->assertJsonPath('data.state', 'waiting')
            ->assertJsonPath('data.reference', $intent->code)->json('data');
        parse_str(parse_url($instructions['qr_url'], PHP_URL_QUERY), $qr);
        $this->assertSame($intent->code, $qr['des']);
        $this->assertSame('35000', $qr['amount']);
        $onTimePayload = $this->payload($intent, 201);
        $this->travel(2)->seconds();
        $this->getJson($path)->assertOk()->assertJsonPath('data.state', 'expired')->assertJsonPath('data.qr_url', null);
        $this->hook($platform, $onTimePayload)->assertOk();
        $this->getJson($path)->assertOk()->assertJsonPath('data.state', 'paid')->assertJsonPath('data.qr_url', null);
        $this->getJson("/api/v1/orders/{$onTime}")->assertOk()
            ->assertJsonPath('data.status', 'confirmed')->assertJsonPath('data.payment.status', 'paid');
        $this->hook($platform, $this->payload($lateIntent, 202))->assertOk();
        $this->assertDatabaseHas('orders', ['id' => $late, 'status' => 'pending']);
        $this->assertDatabaseHas('payments', ['order_id' => $late, 'status' => 'unpaid']);
        $this->assertDatabaseHas('sepay_receipts', ['transaction_id' => '202', 'status' => 'outside_window']);
    }

    public function test_checkout_records_unmatched_amounts_and_rejects_wrong_modes_and_payloads(): void
    {
        $admin = $this->user(UserRole::Admin);
        $this->as($admin);
        $platform = $this->activate('platform', $admin, '00001111');
        $buyer = $this->user();
        $this->as($buyer);
        $product = Product::factory()->create(['name' => 'Máy ảnh <MYFCam>', 'sale_price' => 35000, 'stock' => 5]);
        $accessory = Product::factory()->create(['name' => 'Dây đeo', 'sale_price' => 5000, 'stock' => 5]);
        $body = [
            'method' => 'bank_transfer',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1, 'expected_price' => 35000],
                ['product_id' => $accessory->id, 'quantity' => 2, 'expected_price' => 5000],
            ],
            'customer_info' => ['fullName' => 'Test', 'phone' => '0123456789', 'address' => 'Test'],
        ];
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $id = $this->postJson('/api/v1/orders', $body, $headers)->assertCreated()->json('data.id');
        $this->postJson('/api/v1/orders', $body, $headers)->assertCreated()->assertJsonPath('data.id', $id);
        $this->postJson('/api/v1/orders', array_replace($body, ['method' => 'cod']), $headers)->assertConflict();
        $this->getJson('/api/v1/orders/'.$id.'/payment')->assertOk()->assertJsonPath('data.account', '00001111');
        $intent = SepayIntent::sole();
        $this->as($admin);
        $this->getJson('/api/v1/admin/orders')->assertOk()->assertJsonPath('data.0.payment.sepay', true);
        $this->patchJson('/api/v1/admin/orders/'.$id.'/payment', ['status' => 'paid'])->assertConflict();
        $this->as($buyer);
        config(['sepay.mode' => 'test']);
        $this->hook($platform, $this->payload($intent, 44))->assertForbidden();
        config(['sepay.mode' => 'live']);
        $this->hook($platform, array_replace($this->payload($intent, 44), ['transferAmount' => 44999]))->assertOk();
        $this->assertDatabaseHas('sepay_receipts', ['transaction_id' => '44', 'status' => 'amount_mismatch']);
        $this->assertSame('review', $intent->refresh()->state);
        $this->assertDatabaseHas('orders', ['id' => $id, 'status' => 'pending']);
        $this->assertDatabaseHas('payments', ['order_id' => $id, 'status' => 'unpaid']);
        $this->assertDatabaseCount('purchase_emails', 0);

        $next = $this->postJson('/api/v1/orders', $body, ['Idempotency-Key' => (string) Str::uuid()])->assertCreated()->json('data.id');
        $nextIntent = SepayIntent::where('source', (string) $next)->firstOrFail();
        $this->hook($platform, $this->payload($nextIntent, 45))->assertOk();
        $this->hook($platform, $this->payload($nextIntent, 45))->assertOk();
        $this->assertSame('paid', $nextIntent->refresh()->state);
        $this->assertDatabaseHas('payments', ['order_id' => $next, 'status' => 'paid']);
        $this->assertDatabaseHas('orders', ['id' => $next, 'status' => 'confirmed']);
        $this->assertSame(1, DB::table('order_status_histories')->where('order_id', $next)
            ->where('status', 'confirmed')->whereNull('actor_id')->count());
        $this->assertDatabaseCount('sepay_receipts', 2);

        $email = PurchaseEmail::sole();
        $this->assertSame((int) $next, (int) $email->source_id);
        $this->assertSame('order', $email->kind);
        $this->assertSame($buyer->email, $email->message['recipient']);

        Http::fake(['https://api.resend.com/emails' => Http::sequence()
            ->pushStatus(503)->push(['id' => 'order-test-delivery'])]);
        $this->artisan('myfcam:purchase-emails')->assertSuccessful();
        $this->assertSame(503, (int) $email->refresh()->last_http_status);
        $this->assertNull($email->sent_at);
        $this->assertNotNull($email->message);
        $this->assertDatabaseHas('payments', ['order_id' => $next, 'status' => 'paid']);
        $this->artisan('myfcam:purchase-emails')->assertSuccessful();
        Http::assertSentCount(1);
        config(['services.resend.order_template' => 'changed-after-first-attempt']);
        $this->travel(3)->minutes();
        $this->artisan('myfcam:purchase-emails')->assertSuccessful();
        $this->artisan('myfcam:purchase-emails')->assertSuccessful();
        Http::assertSentCount(2);
        $requests = Http::recorded()->map(fn (array $pair) => $pair[0]);
        $this->assertTrue($requests[0]->hasHeader('Idempotency-Key', 'myfcam-purchase/'.$email->id));
        $this->assertSame($requests[0]->header('Idempotency-Key'), $requests[1]->header('Idempotency-Key'));
        $this->assertSame($requests[0]->data(), $requests[1]->data());
        $sent = $requests[0]->data();
        $this->assertSame([$buyer->email], $sent['to']);
        $this->assertArrayNotHasKey('html', $sent);
        $this->assertArrayNotHasKey('text', $sent);
        $this->assertSame('invoice-paid', $sent['template']['id']);
        $this->assertSame([
            'ORDER_CODE' => \App\Models\Order::findOrFail($next)->code,
            'AMOUNT' => '45.000 ₫',
            'CUSTOMER_NAME' => e($buyer->name),
            'PRODUCT_NAME' => 'Máy ảnh &lt;MYFCam&gt; × 1 · Dây đeo × 2',
            'QUANTITY' => '3',
            'CUSTOMER_PHONE' => '0123456789',
            'PAYMENT_METHOD' => 'Chuyển khoản ngân hàng',
            'PAID_AT' => \App\Models\Payment::where('order_id', $next)->sole()->verified_at->copy()->timezone('Asia/Ho_Chi_Minh')->format('H:i d/m/Y'),
        ], $sent['template']['variables']);
        $this->assertSame('order-test-delivery', $email->refresh()->provider_id);
        $this->assertNull($email->message);
    }

    public function test_otp_is_version_bound_expires_and_can_only_be_consumed_once(): void
    {
        $admin = $this->user(UserRole::Admin);
        $this->as($admin);
        $draft = $this->propose('platform', '00005555');
        $path = '/api/v1/sepay/platform/settings';
        $code = $this->code($admin);
        $details = ['version' => $draft['connection']['version'], 'password' => self::PASSWORD];
        $this->postJson($path.'/resend', $details)->assertTooManyRequests();
        $this->postJson($path.'/approve', $details + ['code' => $code === '000000' ? '000001' : '000000'])->assertUnprocessable();
        $this->travel(6)->minutes();
        $this->postJson($path.'/approve', $details + ['code' => $code])->assertUnprocessable();
        $this->postJson($path.'/resend', $details)->assertOk();
        $this->assertSame(1, SepayConnection::sole()->otp_attempts);
        $this->assertNotSame($code, $this->code($admin));
        $this->postJson($path.'/approve', $details + ['code' => $code])->assertUnprocessable();
        $this->assertSame(2, SepayConnection::sole()->otp_attempts);
        $this->travel(61)->seconds();
        $replacement = $this->propose('platform', '00006666');
        $this->postJson($path.'/approve', $details + ['code' => $this->code($admin)])->assertConflict();
        $details['version'] = $replacement['connection']['version'];
        $this->postJson($path.'/approve', $details + ['code' => $this->code($admin)])->assertOk();
        $this->postJson($path.'/approve', $details + ['code' => $this->code($admin)])->assertUnprocessable();
        $this->postJson($path.'/activate', $details + ['selected_account' => true])->assertConflict();
        $this->assertStringNotContainsString($replacement['secret'], $this->getJson($path)->assertOk()->getContent());
        $this->assertStringNotContainsString($replacement['secret'], DB::table('sepay_connections')->latest('id')->value('signing_secret'));
    }

    public function test_connection_creator_can_reveal_the_existing_keys_with_their_password(): void
    {
        $path = '/api/v1/sepay/platform/settings';
        $owner = $this->user(UserRole::Admin);
        $other = $this->user(UserRole::Admin);
        $this->as($owner);
        $draft = $this->propose('platform', '00001111');
        $details = ['version' => $draft['connection']['version'], 'password' => self::PASSWORD];
        $settings = $this->getJson($path)->assertOk()->assertJsonPath('data.draft.can_reveal_keys', true);
        $this->assertStringNotContainsString($draft['secret'], $settings->getContent());
        $this->assertStringNotContainsString($draft['test_secret'], $settings->getContent());

        $this->postJson($path.'/reveal-keys', array_replace($details, ['password' => 'wrong-password']))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->as($other);
        $this->getJson($path)->assertOk()->assertJsonPath('data.draft.can_reveal_keys', false);
        $this->postJson($path.'/reveal-keys', $details)->assertForbidden();
        $this->assertDatabaseMissing('audit_logs', ['action' => 'sepay.keys_viewed']);

        $this->as($owner);
        $open = $this->postJson($path.'/reveal-keys', $details)
            ->assertOk()
            ->assertJsonPath('data.connection.webhook_url', $draft['connection']['webhook_url'])
            ->assertJsonPath('data.secret', $draft['secret'])
            ->assertJsonPath('data.test_secret', $draft['test_secret']);
        $this->assertStringContainsString('no-store', $open->headers->get('Cache-Control'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'sepay.keys_viewed', 'actor_id' => $owner->id]);
        $audit = DB::table('audit_logs')->where('action', 'sepay.keys_viewed')->first();
        $this->assertStringNotContainsString($draft['secret'], json_encode($audit));

        $this->postJson($path.'/approve', $details + ['code' => $this->code($owner)])->assertOk();
        $this->hook($draft, ['id' => 0], test: true)->assertOk();
        $this->postJson($path.'/activate', $details + ['selected_account' => true])->assertOk()
            ->assertJsonPath('data.active.can_reveal_keys', true);
        $this->postJson($path.'/reveal-keys', $details)->assertOk()->assertJsonPath('data.secret', $draft['secret']);
        $this->postJson($path.'/pause', $details)->assertOk();
        $this->postJson($path.'/revoke', $details + ['confirm_revoke' => true])->assertOk()
            ->assertJsonPath('data.active.can_reveal_keys', false);
        $this->postJson($path.'/reveal-keys', $details)->assertForbidden();
    }

    public function test_diagnostic_transfer_checks_vietinbank_tkp_without_creating_a_sale(): void
    {
        $admin = $this->user(UserRole::Admin);
        $this->as($admin);
        $base = '/api/v1/sepay/platform';
        $draft = $this->postJson($base.'/settings/propose', [
            'bank' => 'VietinBank', 'account' => '00012345', 'holder' => 'TEST MERCHANT',
            'va' => '001', 'va_kind' => 'tkp', 'password' => self::PASSWORD,
        ])->assertOk()->json('data');
        $details = ['version' => $draft['connection']['version'], 'password' => self::PASSWORD];
        $this->postJson($base.'/settings/approve', $details + ['code' => $this->code($admin)])->assertOk();
        $this->hook($draft, ['id' => 0], test: true)->assertOk();
        $this->postJson($base.'/settings/activate', $details + ['selected_account' => true])->assertOk();
        $payment = $this->postJson($base.'/settings/diagnostic', $details)->assertOk()
            ->assertJsonPath('data.diagnostic.account', '00012345')->json('data.diagnostic');
        $this->assertSame('SEVQR TKP001 '.$payment['reference'], $payment['description']);
        parse_str(parse_url($payment['qr_url'], PHP_URL_QUERY), $params);
        $this->assertSame($payment['description'], $params['des']);
        $this->postJson($base.'/settings/diagnostic', $details)->assertOk()->assertJsonPath('data.diagnostic.reference', $payment['reference']);
        $intent = SepayIntent::sole();
        $this->hook($draft, array_replace($this->payload($intent, 98), ['gateway' => 'VietinBank']))->assertOk();
        $this->getJson($base.'/diagnostic/'.$intent->code)->assertOk()->assertJsonPath('data.state', 'paid');
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('software_purchases', 0);
        $this->assertDatabaseCount('sepay_receipts', 1);
        $this->assertDatabaseCount('purchase_emails', 0);
        $this->as($this->user());
        $this->getJson($base.'/diagnostic/'.$intent->code)->assertForbidden();
    }

    private function user(UserRole $role = UserRole::Customer): User
    {
        return User::factory()->create(['role' => $role, 'email_verified_at' => now(), 'password' => self::PASSWORD]);
    }

    private function as(User $user): void
    {
        $this->app['auth']->forgetGuards();
        $this->actingAs($user);
    }

    private function workspace(User $owner): array
    {
        $licenses = app(LicenseService::class);
        $plan = DB::table('software_plans')->where('kind', 'free')->value('id');
        $purchase = $licenses->purchase($owner->id, $plan);

        return [$licenses->desktopAdminAccess($owner->id)['workspace'],
            $licenses->purchaseCredentials($owner->id, $purchase->id)['key']];
    }

    private function propose(string $scope, string $account, ?string $va = null): array
    {
        return $this->postJson('/api/v1/sepay/'.$scope.'/settings/propose', [
            'bank' => 'MBBank', 'account' => $account, 'holder' => 'TEST MERCHANT', 'va' => $va,
            'va_kind' => $va ? 'account' : null, 'password' => self::PASSWORD,
        ])->assertOk()->json('data');
    }

    private function code(User $owner): string
    {
        return Notification::sent($owner, PaymentConfigurationNotification::class)->last()->code;
    }

    private function activate(string $scope, User $owner, string $account, ?string $va = null): array
    {
        $draft = $this->propose($scope, $account, $va);
        $data = ['version' => $draft['connection']['version'], 'password' => self::PASSWORD];
        $base = '/api/v1/sepay/'.$scope.'/settings';
        $this->postJson($base.'/approve', $data + ['code' => $this->code($owner)])->assertOk();
        $this->hook($draft, ['id' => 0], test: true)->assertOk();
        $this->postJson($base.'/activate', $data + ['selected_account' => true])->assertOk();

        return $draft;
    }

    private function payload(SepayIntent $intent, int $id): array
    {
        return [
            'id' => $id, 'gateway' => 'MB', 'code' => $intent->code, 'transferAmount' => $intent->amount,
            'transactionDate' => now('Asia/Ho_Chi_Minh')->format('Y-m-d H:i:s'), 'transferType' => 'in',
            'accountNumber' => $intent->recipient['account'], 'subAccount' => $intent->recipient['va'],
            'referenceCode' => 'BANK-REF', 'content' => 'private-payer', 'accumulated' => 987654321,
        ];
    }

    private function hook(array $connection, array $payload, bool $test = false, ?string $key = null,
        ?int $timestamp = null, bool $tamper = false): TestResponse
    {
        $timestamp ??= now()->timestamp;
        $raw = json_encode($payload, JSON_THROW_ON_ERROR);
        $key ??= $connection[$test ? 'test_secret' : 'secret'];
        $signature = 'sha256='.hash_hmac('sha256', $timestamp.'.'.$raw, $key);
        $path = parse_url($connection['connection'][$test ? 'test_url' : 'webhook_url'], PHP_URL_PATH);

        return $this->call('POST', $path, [], [], [], [
            'HTTP_X_SEPAY_TIMESTAMP' => (string) $timestamp, 'HTTP_X_SEPAY_SIGNATURE' => $signature,
            'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json',
        ], $raw.($tamper ? ' ' : ''));
    }
}
