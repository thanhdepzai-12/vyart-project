<?php

namespace Tests\Feature\AdminDashboard;

use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use App\Services\AdminDashboard\AuditLogService;
use Database\Seeders\AdminDashboardSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminReportsAndAuditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(AdminDashboardSeeder::class);
    }

    public function test_audit_logger_redacts_passwords_tokens_and_license_keys(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $audit = app(AuditLogService::class);

        $log = $audit->record(
            actor: $admin,
            module: 'security',
            action: 'credentials.checked',
            metadata: [
                'email' => 'admin@myfcam.vn',
                'password' => 'SuperSecret123',
                'api_key' => 'r2_live_secret_xyz',
                'nested' => [
                    'license_key' => 'MYFCAM-XXXX-YYYY-ZZZZ',
                    'session_token' => 'tok_abc',
                    'safe_note' => 'ok',
                ],
            ],
        );

        $this->assertSame('admin@myfcam.vn', $log->metadata['email']);
        $this->assertSame('[REDACTED]', $log->metadata['password']);
        $this->assertSame('[REDACTED]', $log->metadata['api_key']);
        $this->assertSame('[REDACTED]', $log->metadata['nested']['license_key']);
        $this->assertSame('[REDACTED]', $log->metadata['nested']['session_token']);
        $this->assertSame('ok', $log->metadata['nested']['safe_note']);
    }

    public function test_dashboard_overview_and_all_eight_backend_reports_plus_real_xlsx_export(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $this->createUser(UserRole::Customer);

        $category = Category::query()->create([
            'name' => 'Film Cameras',
            'slug' => 'film-cameras',
            'is_active' => true,
        ]);

        Product::query()->create([
            'category_id' => $category->id,
            'name' => '=HYPERLINK("http://evil") Canon AE-1',
            'slug' => 'canon-ae-1',
            'sku' => 'CANON-AE1',
            'sale_price' => 4500000,
            'is_active' => true,
        ]);

        Sanctum::actingAs($admin);

        // Real-DB overview
        $overview = $this->getJson('/api/v1/admin/dashboard/overview?period=month')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.inventory.active_products', 1)
            ->assertJsonPath('data.users.customers', 1)
            ->assertJsonStructure([
                'data' => [
                    'revenue' => [
                        'total_actual_revenue',
                        'sales_revenue',
                        'rental_revenue',
                        'software_revenue',
                        'unpaid_order_value',
                        'refundable_deposits_held',
                    ],
                    'months_6',
                    'photobooth',
                ],
            ]);
        $this->assertCount(6, $overview->json('data.months_6'));

        // All 8 reports return valid JSON structures from real DB
        foreach ([
            'products',
            'inventory',
            'sales_orders',
            'rental_orders',
            'customers',
            'revenue',
            'software',
            'licenses_subscriptions',
        ] as $type) {
            $this->getJson("/api/v1/admin/reports/{$type}")
                ->assertOk()
                ->assertJsonPath('success', true)
                ->assertJsonPath('data.type', $type);
        }

        // Export real .xlsx workbook from Backend
        $exportRes = $this->get('/api/v1/admin/reports/products/export');
        $exportRes->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $binary = $exportRes->getContent();
        // Verify PKZIP header signature + embedded sheet XML + formula neutralization
        $this->assertStringStartsWith("PK\x03\x04", $binary);
        $this->assertStringContainsString('xl/worksheets/sheet1.xml', $binary);
        $this->assertStringContainsString('CANON-AE1', $binary);
        $this->assertStringContainsString('&apos;=HYPERLINK', $binary);
        $this->assertStringContainsString('<v>4500000</v>', $binary);

        // Audit log recorded the Excel export
        $this->getJson('/api/v1/admin/audit-logs?module=reports')
            ->assertOk()
            ->assertJsonPath('data.0.action', 'report.exported');
    }

    public function test_report_filters_match_the_preview_and_workbook_in_local_time(): void
    {
        Sanctum::actingAs($this->createUser(UserRole::Admin));
        DB::table('software_products')->insert([
            ['name' => 'Early software', 'slug' => 'early', 'is_active' => false, 'created_at' => '2026-11-30 16:59:59'],
            ['name' => 'Hidden software', 'slug' => 'hidden', 'is_active' => false, 'created_at' => '2026-11-30 17:00:00'],
            ['name' => 'Visible software', 'slug' => 'visible', 'is_active' => true, 'created_at' => '2026-12-01 01:00:00'],
            ['name' => 'Later software', 'slug' => 'later', 'is_active' => false, 'created_at' => '2026-12-01 17:00:00'],
        ]);

        $filters = '?from=2026-12-01&to=2026-12-01&status=inactive';
        $this->getJson('/api/v1/admin/reports/software'.$filters)
            ->assertOk()
            ->assertJsonCount(1, 'data.rows')
            ->assertJsonPath('data.rows.0.name', 'Hidden software')
            ->assertJsonPath('data.rows.0.created_at', '2026-12-01 00:00');

        $binary = $this->get('/api/v1/admin/reports/software/export'.$filters)->assertOk()->getContent();
        $this->assertStringContainsString('Hidden software', $binary);
        $this->assertStringNotContainsString('Early software', $binary);
        $this->assertStringNotContainsString('Visible software', $binary);
        $this->assertStringNotContainsString('Later software', $binary);
        $this->getJson('/api/v1/admin/reports/software?to=2026-11-30')
            ->assertOk()
            ->assertJsonCount(1, 'data.rows');
        $this->getJson('/api/v1/admin/reports/software?from=2026-12-02&to=2026-12-01')
            ->assertUnprocessable();
    }

    public function test_report_revenue_uses_the_local_day_and_keeps_unpaid_as_a_current_balance(): void
    {
        $this->travelTo(Carbon::parse('2026-12-01 02:00:00', 'Asia/Bangkok'));
        $customer = $this->createUser(UserRole::Customer);
        Sanctum::actingAs($this->createUser(UserRole::Admin));

        foreach ([
            ['old', 'paid', '2026-11-30 16:45:00', 1000000],
            ['current', 'paid', '2026-11-30 17:15:00', 2000000],
            ['unpaid', 'unpaid', null, 3000000],
        ] as [$code, $status, $verifiedAt, $amount]) {
            $id = DB::table('orders')->insertGetId([
                'user_id' => $customer->id, 'checkout_key' => Str::uuid()->toString(), 'code' => $code,
                'status' => 'confirmed', 'total_amount' => $amount, 'customer_info' => '{}', 'created_at' => '2026-11-30 15:00:00',
            ]);
            DB::table('payments')->insert(['order_id' => $id, 'method' => 'cod', 'status' => $status, 'amount' => $amount, 'verified_at' => $verifiedAt]);
        }

        $this->getJson('/api/v1/admin/reports/revenue?period=day')
            ->assertOk()
            ->assertJsonPath('data.rows.0.amount', 2000000)
            ->assertJsonPath('data.rows.3.amount', 2000000)
            ->assertJsonPath('data.rows.4.amount', 3000000);
    }

    private function createUser(UserRole $role): User
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        return $user->refresh();
    }
}
