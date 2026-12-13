<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\SocialAccount;
use App\Models\User;
use App\Notifications\PasswordResetCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Schema;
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
        $this->putJson('/api/v1/auth/password', array_replace($newPassword, [
            'password_confirmation' => 'not-matching', 'current_password' => 'test-password',
        ]))->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->putJson('/api/v1/auth/password', $newPassword + ['google_password_setup_available' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->putJson('/api/v1/auth/password', $newPassword + ['current_password' => 'test-password'])
            ->assertNoContent();
    }

    public function test_password_reset_requires_the_emailed_code_and_consumes_both_credentials(): void
    {
        Notification::fake();
        $user = User::factory()->create(['password_configured' => false]);
        $other = User::factory()->create();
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
        $this->assertTrue($user->password_configured);
    }

    public function test_rejected_password_confirmation_keeps_the_existing_password_and_reset_token(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        $originalHash = $user->password;
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertNoContent();
        $code = Notification::sent($user, PasswordResetCodeNotification::class)->sole()->code;
        $token = $this->postJson('/api/v1/auth/verify-password-reset-code', ['email' => $user->email, 'code' => $code])
            ->assertOk()->json('data.token');
        $body = [
            'email' => $user->email, 'token' => $token,
            'password' => 'replacement-password', 'password_confirmation' => 'not-matching',
        ];
        $this->postJson('/api/v1/auth/reset-password', $body)
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertSame($originalHash, $user->refresh()->password);

        $body['password_confirmation'] = $body['password'];
        $this->postJson('/api/v1/auth/reset-password', $body)->assertNoContent();
        $this->assertTrue(Hash::check($body['password'], $user->refresh()->password));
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

    public function test_dropped_auth_tables_do_not_break_sanctum_or_password_reset_checks(): void
    {
        foreach (['password_reset_tokens', 'personal_access_tokens', 'jobs', 'job_batches', 'failed_jobs', 'rental_orders', 'rental_events'] as $table) {
            $this->assertFalse(Schema::hasTable($table), "Expected unused table {$table} to be dropped.");
        }

        $this->withToken('1|invalid-stale-bearer-token')->getJson('/api/v1/profile')->assertUnauthorized();
        $user = User::factory()->create();
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email, 'token' => 'legacy-link-token',
            'password' => 'new-password', 'password_confirmation' => 'new-password',
        ])->assertUnprocessable()->assertJsonValidationErrors('token');
    }

    public function test_google_callback_uses_verified_provider_identity(): void
    {
        $identity = (new OAuthUser)->setRaw(['email_verified' => true])
            ->map(['id' => 'verified-google-id', 'email' => 'google@example.test', 'name' => 'Google Customer']);
        $provider = $this->mock(GoogleProvider::class);
        $provider->shouldReceive('user')->twice()->andReturn($identity);
        Socialite::shouldReceive('driver')->twice()->with('google')->andReturn($provider);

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
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->get('/api/v1/auth/google/callback')->assertRedirect(config('app.frontend_url').'/login?oauth=success');
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('data.google_password_setup_available', false);
        $replacement = ['password' => 'replacement-password', 'password_confirmation' => 'replacement-password'];
        $this->putJson('/api/v1/auth/password', $replacement)
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->putJson('/api/v1/auth/password', $replacement + ['current_password' => $newPassword['password']])
            ->assertNoContent();
    }

    public function test_setting_or_changing_password_keeps_stateful_sanctum_api_session_authenticated(): void
    {
        $identity = (new OAuthUser)->setRaw(['email_verified' => true])
            ->map(['id' => 'google-checkout-id', 'email' => 'google.buyer@gmail.com', 'name' => 'Google Buyer']);
        $provider = $this->mock(GoogleProvider::class);
        $provider->shouldReceive('user')->once()->andReturn($identity);
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $statefulHeaders = ['Referer' => rtrim(config('app.frontend_url'), '/').'/'];

        $this->get('/api/v1/auth/google/callback')
            ->assertRedirect(config('app.frontend_url').'/login?oauth=success');

        $this->withHeaders($statefulHeaders)
            ->postJson('/api/v1/cart/merge', ['items' => []])
            ->assertOk();

        $this->putJson('/api/v1/auth/password', [
            'password' => 'google-new-password',
            'password_confirmation' => 'google-new-password',
        ])->assertNoContent();

        // Simulate a new PHP request where the web guard loads the user fresh from the database.
        Auth::forgetGuards();

        // Buying a product immediately hits Sanctum stateful API routes (cart, addresses, orders).
        $this->withHeaders($statefulHeaders)
            ->getJson('/api/v1/profile/addresses')
            ->assertOk();
        $this->withHeaders($statefulHeaders)
            ->putJson('/api/v1/cart', ['items' => []])
            ->assertOk();

        // Normal password change must also keep the current stateful API session valid.
        $this->putJson('/api/v1/auth/password', [
            'current_password' => 'google-new-password',
            'password' => 'updated-buyer-password',
            'password_confirmation' => 'updated-buyer-password',
        ])->assertNoContent();

        Auth::forgetGuards();

        $this->withHeaders($statefulHeaders)
            ->getJson('/api/v1/profile/addresses')
            ->assertOk();

        // A stale password_hash_web from another session must still be logged out by Sanctum.
        $this->withSession(['password_hash_web' => 'stale-password-hash']);
        Auth::forgetGuards();
        $this->withHeaders($statefulHeaders)
            ->getJson('/api/v1/profile/addresses')
            ->assertUnauthorized();
    }

    public function test_google_links_verified_gmail_to_the_existing_admin_and_keeps_password_login(): void
    {
        $admin = User::factory()->create([
            'email' => 'owner.example@gmail.com', 'role' => UserRole::Admin, 'root_admin' => true,
            'password' => 'original-admin-password',
        ]);
        $identity = (new OAuthUser)->setRaw(['email_verified' => true])
            ->map(['id' => 'owner-identity', 'email' => 'Owner.Example@gmail.com', 'name' => 'Google Name']);
        $provider = $this->mock(GoogleProvider::class);
        $provider->shouldReceive('user')->twice()->andReturn($identity);
        Socialite::shouldReceive('driver')->twice()->with('google')->andReturn($provider);
        $endpoint = '/api/v1/auth/google/callback';
        $success = config('app.frontend_url').'/login?oauth=success';

        $this->get($endpoint)->assertRedirect($success);
        $this->getJson('/api/v1/profile')->assertOk()->assertJsonPath('data.id', $admin->id)
            ->assertJsonPath('data.is_root_admin', true)->assertJsonPath('data.name', $admin->name)
            ->assertJsonPath('data.google_password_setup_available', false);
        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $admin->id, 'provider' => 'google', 'provider_subject' => 'owner-identity',
        ]);

        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'original-admin-password'])
            ->assertOk()->assertJsonPath('data.id', $admin->id)->assertJsonPath('data.is_root_admin', true);
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->get($endpoint)->assertRedirect($success);
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('social_accounts', 1);
    }

    public function test_google_requires_verified_gmail_on_both_sides_and_preserves_existing_links(): void
    {
        $unverified = User::factory()->unverified()->create(['email' => 'unverified@gmail.com']);
        $otherDomain = User::factory()->create(['email' => 'owner@example.test']);
        $gmail = User::factory()->create(['email' => 'verified@gmail.com']);
        $linked = User::factory()->create(['email' => 'linked@gmail.com']);
        $link = ['user_id' => $linked->id, 'provider' => 'google', 'provider_subject' => 'original-identity'];
        SocialAccount::query()->create($link);
        $provider = $this->mock(GoogleProvider::class);
        Socialite::shouldReceive('driver')->times(4)->with('google')->andReturn($provider);

        foreach ([
            [$unverified, true, 'email_in_use'],
            [$otherDomain, true, 'email_in_use'],
            [$gmail, false, 'failed'],
            [$linked, true, 'email_in_use'],
        ] as [$account, $googleVerified, $status]) {
            $provider->shouldReceive('user')->once()->andReturn(
                (new OAuthUser)->setRaw(['email_verified' => $googleVerified])
                    ->map(['id' => 'identity-'.$account->id, 'email' => $account->email, 'name' => $account->name]),
            );
            $this->get('/api/v1/auth/google/callback')->assertRedirect(config('app.frontend_url').'/login?oauth='.$status);
            $this->assertGuest('web');
        }

        $this->assertDatabaseCount('social_accounts', 1);
        $this->assertDatabaseHas('social_accounts', $link);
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

    public function test_only_root_can_grant_admin_and_ordinary_admin_cannot_demote_root(): void
    {
        $root = User::factory()->create(['role' => UserRole::Admin, 'root_admin' => true]);
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $customer = User::factory()->create();
        $path = '/api/v1/admin/users/'.$customer->id.'/admin';

        $this->putJson($path)->assertUnauthorized();
        $this->actingAs($customer, 'web')->putJson($path)->assertForbidden();
        $this->actingAs($admin, 'web')->putJson($path)->assertForbidden();
        $this->putJson('/api/v1/admin/staff/'.$root->id.'/permissions', ['role' => 'customer'])
            ->assertMethodNotAllowed();
        $this->actingAs($root, 'web')->getJson('/api/v1/profile')->assertJsonPath('data.id', $root->id)
            ->assertJsonPath('data.is_root_admin', true);
        $this->getJson('/api/v1/admin/users?'.http_build_query(['q' => $customer->email, 'role' => 'customer']))
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $customer->id);
        $this->putJson($path)->assertOk()->assertJsonPath('data.role', 'admin')
            ->assertJsonPath('data.is_root_admin', false);
        $this->putJson($path)->assertOk();
        $this->assertDatabaseCount('audit_logs', 1);
        $this->assertDatabaseHas('audit_logs', ['action' => 'users.admin_granted', 'actor_id' => $root->id]);
    }
}
