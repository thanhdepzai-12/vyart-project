<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class FoundationTest extends TestCase
{
    use RefreshDatabase;

    public function test_backend_is_healthy_and_exposes_the_csrf_endpoint(): void
    {
        $this->get('/up')->assertOk();
        $this->get('/sanctum/csrf-cookie')->assertNoContent()->assertCookie('XSRF-TOKEN');
    }

    public function test_cors_allows_credentials_only_from_the_configured_frontend(): void
    {
        $allowedOrigin = 'http://localhost:5173';
        $preflight = ['Access-Control-Request-Method' => 'GET'];

        $this->options('/api/v1/categories', headers: $preflight + ['Origin' => $allowedOrigin])
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', $allowedOrigin)
            ->assertHeader('Access-Control-Allow-Credentials', 'true');

        $untrusted = $this->options('/api/v1/categories', headers: $preflight + ['Origin' => 'https://untrusted.example']);

        $this->assertContains($untrusted->headers->get('Access-Control-Allow-Origin'), [null, $allowedOrigin]);
    }

    public function test_new_users_default_to_customer_and_cannot_mass_assign_admin(): void
    {
        $user = User::create([
            'name' => 'Example User',
            'email' => 'example@example.test',
            'password' => 'test-password',
            'role' => UserRole::Admin,
        ])->refresh();

        $this->assertSame(UserRole::Customer, $user->role);
        $this->assertTrue(Hash::check('test-password', $user->password));
        $this->assertArrayNotHasKey('password', $user->toArray());
    }

    public function test_catalog_seeding_is_repeatable_and_preserves_existing_products(): void
    {
        $this->seed();
        $product = Product::where('sku', 'MFC-DEMO-CAMERA')->firstOrFail();
        $product->update(['sale_price' => 3_000_000]);
        $this->seed();

        $this->assertDatabaseCount('categories', 2);
        $this->assertDatabaseCount('brands', 1);
        $this->assertDatabaseCount('products', 1);
        $this->assertSame(3_000_000, $product->refresh()->sale_price);
        $this->assertSame('may-anh', $product->category->slug);
        $this->assertSame('thuong-hieu-demo', $product->brand->slug);
    }

    public function test_products_require_an_existing_category(): void
    {
        $this->expectException(QueryException::class);

        Product::factory()->create(['category_id' => 999_999]);
    }
}
