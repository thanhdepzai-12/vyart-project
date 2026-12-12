<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use App\Notifications\PasswordResetCodeNotification;
use Database\Seeders\AdminDashboardSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\GoogleProvider;
use Laravel\Socialite\Two\User as OAuthUser;
use Tests\TestCase;

class IdentityTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_profile_and_login_use_the_web_session(): void
    {
        $this->get('/api/v1/profile')->assertUnauthorized();
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Khách MYFCam', 'email' => 'CUSTOMER@example.test', 'password' => 'test-password',
            'password_confirmation' => 'test-password', 'role' => 'admin',
        ])->assertCreated()->assertJsonPath('data.role', 'customer')->assertJsonPath('data.email', 'customer@example.test');

        $this->patchJson('/api/v1/profile', ['name' => 'Tên mới', 'role' => 'staff'])
            ->assertOk()->assertJsonPath('data.name', 'Tên mới')->assertJsonPath('data.role', 'customer');
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->getJson('/api/v1/profile')->assertUnauthorized();
        $this->postJson('/api/v1/auth/login', ['email' => 'customer@example.test', 'password' => 'test-password'])
            ->assertOk()->assertJsonPath('data.name', 'Tên mới');
        $newPassword = ['password' => 'replacement-password', 'password_confirmation' => 'replacement-password'];
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('data.google_password_setup_available', false);
        $this->putJson('/api/v1/auth/password', $newPassword + ['google_password_setup_available' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->putJson('/api/v1/auth/password', $newPassword + ['current_password' => 'test-password'])
            ->assertNoContent();
    }

    public function test_password_reset_requires_the_emailed_code_and_consumes_both_credentials(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        $other = User::factory()->create();
        $user->createToken('old-session');
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'unknown@example.test'])->assertNoContent();
        Notification::assertNothingSent();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertNoContent();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertNoContent();
        $notification = Notification::sent($user, PasswordResetCodeNotification::class)->sole();
        $code = $notification->code;
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $code);
        $this->assertStringContainsString($code, (string) $notification->toMail($user)->render());
        $this->assertDatabaseMissing('password_reset_codes', ['code_hash' => $code]);

        $body = ['email' => $user->email, 'token' => $code, 'password' => 'new-password', 'password_confirmation' => 'new-password'];
        $this->postJson('/api/v1/auth/reset-password', $body)->assertUnprocessable()->assertJsonValidationErrors('token');
        $verify = '/api/v1/auth/verify-password-reset-code';
        $wrong = $code === '000000' ? '111111' : '000000';
        $this->postJson($verify, ['email' => $user->email, 'code' => $wrong])
            ->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->postJson($verify, ['email' => $other->email, 'code' => $code])->assertUnprocessable();
        $valid = ['email' => $user->email, 'code' => $code];
        $body['token'] = $this->postJson($verify, $valid)->assertOk()->json('data.token');
        $this->postJson($verify, $valid)->assertUnprocessable();
        $this->postJson('/api/v1/auth/reset-password', $body)->assertNoContent();
        $this->postJson('/api/v1/auth/reset-password', $body)->assertUnprocessable();
        $this->assertTrue(Hash::check('new-password', $user->refresh()->password));
        $this->assertCount(0, $user->tokens);
    }

    public function test_recovery_code_expires_and_limits_attempts_per_issued_code(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        $email = ['email' => $user->email];
        $request = '/api/v1/auth/forgot-password';
        $verify = '/api/v1/auth/verify-password-reset-code';
        $this->postJson($request, $email)->assertNoContent();
        $code = Notification::sent($user, PasswordResetCodeNotification::class)->sole()->code;
        $wrong = $code === '000000' ? '111111' : '000000';
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson($verify, $email + ['code' => $wrong])->assertUnprocessable();
        }
        $this->postJson($verify, $email + ['code' => $code])->assertUnprocessable();

        $this->travel(2)->minutes();
        $this->postJson($request, $email)->assertNoContent();
        $next = Notification::sent($user, PasswordResetCodeNotification::class)->last()->code;
        $this->travel(10)->minutes();
        $this->postJson($verify, $email + ['code' => $next])->assertUnprocessable();
    }

    public function test_previously_sent_password_reset_links_still_work(): void
    {
        $user = User::factory()->create();
        $token = Password::createToken($user);
        $body = ['email' => $user->email, 'token' => $token, 'password' => 'new-password', 'password_confirmation' => 'new-password'];
        $this->postJson('/api/v1/auth/reset-password', $body)->assertNoContent();
        $this->postJson('/api/v1/auth/reset-password', $body)->assertUnprocessable();
    }

    public function test_google_callback_uses_verified_provider_identity(): void
    {
        $identity = (new OAuthUser)->setRaw(['email_verified' => true])
            ->map(['id' => 'verified-google-id', 'email' => 'google@example.test', 'name' => 'Google Customer']);
        $provider = $this->mock(GoogleProvider::class);
        $provider->shouldReceive('user')->once()->andReturn($identity);
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $this->get('/api/v1/auth/google/callback')->assertRedirect(config('app.frontend_url').'/login?oauth=success');
        $this->assertDatabaseHas('social_accounts', ['provider_subject' => 'verified-google-id']);
        $this->getJson('/api/v1/profile')->assertOk()
            ->assertJsonPath('data.role', 'customer')
            ->assertJsonPath('data.google_password_setup_available', true);

        $newPassword = ['password' => 'google-account-password', 'password_confirmation' => 'google-account-password'];
        $this->putJson('/api/v1/auth/password', $newPassword)->assertNoContent();
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('data.google_password_setup_available', false);
        $this->putJson('/api/v1/auth/password', $newPassword)
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->postJson('/api/v1/auth/login', ['email' => 'google@example.test', 'password' => $newPassword['password']])
            ->assertOk();
    }

    public function test_google_password_setup_expires_and_cannot_survive_a_password_change(): void
    {
        $identity = (new OAuthUser)->setRaw(['email_verified' => true])
            ->map(['id' => 'verified-google-id', 'email' => 'google@example.test', 'name' => 'Google Customer']);
        $provider = $this->mock(GoogleProvider::class);
        $provider->shouldReceive('user')->twice()->andReturn($identity);
        Socialite::shouldReceive('driver')->twice()->with('google')->andReturn($provider);
        $endpoint = '/api/v1/auth/google/callback';
        $password = ['password' => 'replacement-password', 'password_confirmation' => 'replacement-password'];
        $this->get($endpoint)->assertRedirect();

        $this->travel(10)->minutes();
        $this->putJson('/api/v1/auth/password', $password)->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->get($endpoint)->assertRedirect();
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('data.google_password_setup_available', true);
        User::query()->where('email', 'google@example.test')->firstOrFail()->update(['password' => 'changed-elsewhere']);
        $this->putJson('/api/v1/auth/password', $password)->assertUnprocessable()->assertJsonValidationErrors('current_password');
    }

    public function test_only_admin_can_assign_staff_permissions_and_cannot_create_an_admin(): void
    {
        $this->seed(AdminDashboardSeeder::class);
        $customer = User::factory()->create();
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $path = '/api/v1/admin/staff/'.$customer->id.'/permissions';
        $body = ['role' => 'staff', 'permissions' => ['catalog.manage']];
        $this->actingAs($customer)->putJson($path, $body)->assertForbidden();
        $this->actingAs($admin)->putJson($path, ['role' => 'admin', 'permissions' => []])->assertUnprocessable();
        $this->putJson($path, $body)->assertOk()->assertJsonPath('data.role', 'staff');
        $this->assertTrue($customer->refresh()->can('catalog.manage'));
        $this->assertFalse($customer->can('payments.verify'));
    }

    public function test_only_root_can_grant_admin_and_ordinary_admin_cannot_demote_root(): void
    {
        $root = User::factory()->create(['role' => UserRole::Admin, 'root_admin' => true]);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $customer = User::factory()->create();
        $customer->createToken('previous-device');
        $path = '/api/v1/admin/users/'.$customer->id.'/admin';

        $this->putJson($path)->assertUnauthorized();
        $this->actingAs($customer, 'web')->putJson($path)->assertForbidden();
        $this->actingAs($admin, 'web')->putJson($path)->assertForbidden();
        $this->putJson('/api/v1/admin/staff/'.$root->id.'/permissions', ['role' => 'customer'])
            ->assertUnprocessable();
        $this->actingAs($root, 'web')->getJson('/api/v1/profile')->assertJsonPath('data.id', $root->id)
            ->assertJsonPath('data.is_root_admin', true);
        $this->getJson('/api/v1/admin/users?'.http_build_query(['q' => $customer->email, 'role' => 'customer']))
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $customer->id);
        $this->putJson($path)->assertOk()->assertJsonPath('data.role', 'admin')
            ->assertJsonPath('data.is_root_admin', false);
        $this->putJson($path)->assertOk();
        $this->assertDatabaseCount('audit_logs', 1);
        $this->assertDatabaseHas('audit_logs', ['action' => 'staff.admin_granted', 'actor_id' => $root->id]);
        $this->assertCount(0, $customer->tokens);
    }
}
