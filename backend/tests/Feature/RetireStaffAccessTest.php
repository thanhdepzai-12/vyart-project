<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\SoftwareLicense;
use App\Models\SoftwareProduct;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\TestCase;

class RetireStaffAccessTest extends TestCase
{
    public function test_upgrade_removes_only_staff_access_and_preserves_customer_purchases_and_audit_history(): void
    {
        $storage = sys_get_temp_dir().'/vyart-staff-upgrade-'.Str::uuid();
        $this->beforeApplicationDestroyed(fn () => File::deleteDirectory($storage));
        $this->app->useStoragePath($storage);
        config([
            'database.default' => 'staff_upgrade',
            'database.connections.staff_upgrade' => array_replace(config('database.connections.sqlite'), ['database' => ':memory:']),
            'session.driver' => 'database',
        ]);
        $retirement = database_path('migrations/2026_12_10_000003_retire_staff_access.php');
        $paths = array_values(array_filter(
            glob(database_path('migrations/*.php')),
            static fn (string $path): bool => basename($path) < basename($retirement),
        ));
        $migrator = app('migrator');
        $migrator->getRepository()->createRepository();
        $migrator->run($paths);

        $admin = User::factory()->create(['role' => UserRole::Admin, 'root_admin' => true]);
        $employee = User::factory()->create();
        $historicalActor = User::factory()->create();
        $boothOwner = User::factory()->create();
        $formerStaff = collect([$employee->id, $historicalActor->id, $boothOwner->id]);
        DB::table('users')->whereIn('id', $formerStaff)->update(['role' => 'staff']);
        $permission = DB::table('permissions')->insertGetId(['slug' => 'catalog.manage', 'name' => 'Catalog', 'group' => 'catalog']);
        foreach ($formerStaff->push($admin->id) as $id) {
            DB::table('staff_permissions')->insert(['user_id' => $id, 'permission_id' => $permission, 'granted_by' => $admin->id]);
            DB::table('sessions')->insert(['id' => 'session-'.$id, 'user_id' => $id, 'payload' => '', 'last_activity' => now()->timestamp]);
        }
        $oldToken = $historicalActor->createToken('old-staff-token')->plainTextToken;
        $boothOwner->createToken('old-owner-token');
        $admin->createToken('admin-token');
        DB::table('audit_logs')->insert([
            'actor_id' => $historicalActor->id, 'actor_role' => 'staff', 'module' => 'sales', 'action' => 'order.updated',
        ]);
        $plan = SoftwareProduct::query()->create(['name' => 'Desktop', 'slug' => 'myfcam-photobooth-desktop', 'is_active' => true])
            ->plans()->create(['name' => 'Access', 'kind' => 'monthly', 'price' => 10000, 'duration_days' => 30]);
        DB::table('software_purchases')->insert([
            'user_id' => $boothOwner->id, 'software_plan_id' => $plan->id, 'code' => 'PREVIOUS-ORDER',
            'amount' => 10000, 'kind' => 'monthly', 'device_limit' => 1, 'status' => 'paid',
        ]);
        $key = 'MFC-'.bin2hex(random_bytes(24));
        $license = SoftwareLicense::query()->create([
            'user_id' => $boothOwner->id, 'software_plan_id' => $plan->id, 'key_hash' => hash('sha256', $key),
            'desktop_access_key' => $key, 'desktop_admin_pin' => '0427', 'expires_at' => now()->addMonth(), 'device_limit' => 1,
        ]);

        $migrator->run([$retirement]);

        $this->assertFalse(Schema::hasTable('staff_permissions'));
        $this->assertFalse(Schema::hasTable('permissions'));
        $this->assertDatabaseMissing('users', ['id' => $employee->id]);
        $this->assertFalse($historicalActor->refresh()->canSignIn());
        $this->assertSame(UserRole::Customer, $boothOwner->refresh()->role);
        $this->assertTrue($boothOwner->canSignIn());
        $this->assertTrue($admin->refresh()->isRootAdmin());
        $this->assertDatabaseHas('software_purchases', ['code' => 'PREVIOUS-ORDER', 'user_id' => $boothOwner->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'order.updated', 'actor_id' => $historicalActor->id]);
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->assertDatabaseMissing('sessions', ['user_id' => $boothOwner->id]);
        $this->assertDatabaseMissing('sessions', ['user_id' => $historicalActor->id]);
        $this->assertDatabaseHas('sessions', ['user_id' => $admin->id]);
        $this->assertSame([], DB::select('PRAGMA foreign_key_check'));

        $backups = File::glob($storage.'/app/private/retired-staff/*.enc');
        $this->assertCount(1, $backups);
        $backup = json_decode(Crypt::decryptString(File::get($backups[0])), true, 512, JSON_THROW_ON_ERROR);
        $this->assertCount(3, $backup['users']);
        $this->assertCount(4, $backup['staff_permissions']);

        $loginKey = Auth::guard('web')->getName();
        $this->withSession([$loginKey => $boothOwner->id])->getJson('/api/v1/profile')->assertUnauthorized();
        Auth::forgetGuards();
        $this->postJson('/api/v1/auth/login', ['email' => $historicalActor->email, 'password' => 'password'])->assertUnprocessable();
        $this->withToken($oldToken)->getJson('/api/v1/admin/dashboard/overview')->assertUnauthorized();
        $this->withoutToken();
        Auth::forgetGuards();
        $this->postJson('/api/v1/auth/login', ['email' => $boothOwner->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('data.role', 'customer');
        Auth::forgetGuards();
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('data.id', $boothOwner->id);
        $this->getJson('/api/v1/licenses/desktop-admin')->assertOk()->assertJsonPath('data.available', true);
        $this->postJson('/api/v1/licenses/'.$license->id.'/desktop-credentials')->assertOk()->assertJsonPath('data.key', $key);

        $this->expectException(QueryException::class);
        DB::table('users')->where('id', $boothOwner->id)->update(['role' => 'staff']);
    }
}
