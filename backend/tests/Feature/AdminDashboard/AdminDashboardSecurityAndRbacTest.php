<?php

namespace Tests\Feature\AdminDashboard;

use App\Enums\UserRole;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\AdminDashboardSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminDashboardSecurityAndRbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(AdminDashboardSeeder::class);
    }

    public function test_settings_seeder_is_idempotent_and_does_not_restore_staff_tables(): void
    {
        $this->seed(AdminDashboardSeeder::class);

        $this->assertFalse(Schema::hasTable('permissions'));
        $this->assertFalse(Schema::hasTable('staff_permissions'));
        $this->assertDatabaseHas('settings', ['key' => 'payment.transfer_prefix']);
        $this->assertDatabaseHas('settings', ['key' => 'rental.default_deposit_percent']);
    }

    public function test_only_admin_can_manage_the_dashboard_and_old_staff_routes_are_gone(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $customer = $this->createUser(UserRole::Customer);

        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/admin/dashboard/overview')->assertForbidden();
        $this->getJson('/api/v1/admin/audit-logs')->assertForbidden();
        $this->getJson('/api/v1/admin/settings')->assertForbidden();
        $this->getJson('/api/v1/admin/reports/products')->assertForbidden();

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/dashboard/overview')->assertOk()
            ->assertJsonPath('data.finance_visible', true)->assertJsonMissingPath('data.users.staff');
        $this->getJson('/api/v1/admin/reports/revenue')->assertOk();
        $this->getJson('/api/v1/admin/staff')->assertNotFound();
        $this->postJson('/api/v1/admin/staff', ['role' => 'staff'])->assertMethodNotAllowed();
        $this->putJson('/api/v1/admin/staff/'.$customer->id.'/permissions', ['role' => 'staff'])->assertMethodNotAllowed();
        $this->getJson('/api/v1/admin/permissions')->assertNotFound();
        $this->assertSame(UserRole::Customer, $customer->refresh()->role);
    }

    public function test_admin_can_manage_catalog_metadata_and_system_settings_with_audit_trail(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        Sanctum::actingAs($admin);

        // Category + Brand CRUD
        $cat = $this->postJson('/api/v1/admin/catalog/categories', [
            'name' => 'Mirrorless Cameras',
            'description' => 'Máy ảnh không gương lật',
        ])->assertCreated();
        $catId = $cat->json('data.id');

        $brand = $this->postJson('/api/v1/admin/catalog/brands', [
            'name' => 'Fujifilm',
        ])->assertCreated();
        $brandId = $brand->json('data.id');

        // Attach a product -> deleting category is blocked to protect referential integrity
        Product::query()->create([
            'category_id' => $catId,
            'brand_id' => $brandId,
            'name' => 'Fujifilm X-T5',
            'slug' => 'fujifilm-x-t5',
            'sku' => 'FUJI-XT5-001',
            'sale_price' => 42000000,
            'is_active' => true,
        ]);

        $this->deleteJson("/api/v1/admin/catalog/categories/{$catId}")->assertUnprocessable();
        $this->deleteJson("/api/v1/admin/catalog/brands/{$brandId}")->assertUnprocessable();

        // Update System Settings
        $this->putJson('/api/v1/admin/settings', [
            'settings' => [
                ['group' => 'payment', 'key' => 'payment.bank_name', 'value' => 'Vietcombank', 'is_public' => true],
                ['group' => 'rental', 'key' => 'rental.default_deposit_percent', 'value' => 35, 'is_public' => false],
            ],
        ])->assertOk();

        $this->assertDatabaseHas('settings', ['key' => 'payment.bank_name']);
        $this->assertDatabaseHas('audit_logs', ['module' => 'settings', 'action' => 'settings.updated']);
    }

    private function createUser(UserRole $role): User
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        return $user->refresh();
    }
}
