<?php

namespace Tests\Feature\AdminDashboard;

use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Permission;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\AdminDashboardSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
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

    public function test_seeder_is_idempotent_and_registers_permissions_and_settings(): void
    {
        $this->seed(AdminDashboardSeeder::class);

        $this->assertSame(12, Permission::query()->count());
        $this->assertDatabaseHas('settings', ['key' => 'payment.transfer_prefix']);
        $this->assertDatabaseHas('settings', ['key' => 'rental.default_deposit_percent']);
    }

    public function test_admin_creates_staff_with_granular_permissions_and_staff_cannot_escalate(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $customer = $this->createUser(UserRole::Customer);

        // Customer blocked from every admin dashboard endpoint
        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/admin/dashboard/overview')->assertForbidden();
        $this->getJson('/api/v1/admin/staff')->assertForbidden();
        $this->getJson('/api/v1/admin/audit-logs')->assertForbidden();
        $this->getJson('/api/v1/admin/settings')->assertForbidden();
        $this->getJson('/api/v1/admin/reports/products')->assertForbidden();

        // Admin creates Staff with ONLY dashboard.view and catalog.manage
        Sanctum::actingAs($admin);
        $createRes = $this->postJson('/api/v1/admin/staff', [
            'name' => 'Nhan Vien Kho',
            'email' => 'staff.kho@myfcam.vn',
            'password' => 'StrongPass123!',
            'permissions' => ['dashboard.view', 'catalog.manage'],
        ])->assertCreated()
            ->assertJsonPath('data.role', 'staff');

        $staffId = $createRes->json('data.id');
        $staff = User::query()->findOrFail($staffId);

        // Audit log recorded for staff creation
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'module' => 'staff',
            'action' => 'staff.created',
            'target_id' => (string) $staffId,
        ]);

        // Staff CAN access allowed modules (dashboard + catalog)
        Sanctum::actingAs($staff);
        $this->getJson('/api/v1/admin/dashboard/overview')->assertOk()
            ->assertJsonPath('data.finance_visible', false)->assertJsonMissingPath('data.revenue');
        $this->postJson('/api/v1/admin/catalog/categories', [
            'name' => 'Medium Format',
        ])->assertCreated();

        // Staff CANNOT access ungranted sensitive modules or escalate privileges
        $this->getJson('/api/v1/admin/reports/revenue')->assertForbidden();
        $this->getJson('/api/v1/admin/reports/revenue/export')->assertForbidden();
        $this->getJson('/api/v1/admin/audit-logs')->assertForbidden();
        $this->getJson('/api/v1/admin/settings')->assertForbidden();
        $this->putJson("/api/v1/admin/staff/{$staffId}/permissions", [
            'role' => 'admin',
            'permissions' => ['reports.export'],
        ])->assertForbidden();

        // Admin grants reports.view & reports.export to Staff -> now allowed
        Sanctum::actingAs($admin);
        $this->putJson("/api/v1/admin/staff/{$staffId}/permissions", [
            'role' => 'staff',
            'permissions' => ['dashboard.view', 'reports.view', 'reports.export'],
        ])->assertOk();

        // Admin cannot self-demote
        $this->putJson("/api/v1/admin/staff/{$admin->id}/permissions", [
            'role' => 'customer',
        ])->assertUnprocessable();

        Sanctum::actingAs($staff);
        $this->getJson('/api/v1/admin/reports/revenue')->assertOk();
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
