<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductReviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_reviews_require_an_account_and_recalculate_the_distribution_when_updated(): void
    {
        $product = Product::factory()->create();
        $path = '/api/v1/products/'.$product->id.'/reviews';
        $buyer = User::factory()->create(['name' => 'Mai Anh']);
        $other = User::factory()->create();

        $this->getJson($path)->assertOk()->assertJsonPath('meta.summary.count', 0)
            ->assertJsonPath('meta.summary.average', null)->assertJsonPath('meta.my_review', null);
        $this->putJson($path, ['rating' => 5])->assertUnauthorized();

        $this->actingAs($buyer, 'sanctum')->putJson($path, ['rating' => 6])->assertUnprocessable()
            ->assertJsonValidationErrors('rating');
        $id = $this->putJson($path, ['rating' => 5, 'comment' => 'Máy cầm vừa tay.'])
            ->assertCreated()->assertJsonPath('data.author', 'Mai Anh')->json('data.id');

        $this->actingAs($other, 'sanctum')->getJson($path)->assertOk()
            ->assertJsonPath('meta.my_review', null)->assertJsonMissingPath('data.0.email')
            ->assertJsonMissingPath('data.0.user_id');
        $this->putJson($path, ['rating' => 3, 'user_id' => $buyer->id])->assertCreated();

        $this->actingAs($buyer, 'sanctum')->putJson($path, ['rating' => 4, 'comment' => 'Máy dễ dùng.'])
            ->assertOk()->assertJsonPath('data.id', $id);
        $this->getJson($path)->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.my_review.comment', 'Máy dễ dùng.')
            ->assertJsonPath('meta.summary.average', 3.5)
            ->assertJsonPath('meta.summary.distribution.4', 1)
            ->assertJsonPath('meta.summary.distribution.5', 0);
        $this->assertDatabaseCount('product_reviews', 2);
    }

    public function test_reviews_are_unavailable_for_hidden_products(): void
    {
        $hidden = Product::factory()->create(['is_active' => false]);
        $path = '/api/v1/products/'.$hidden->id.'/reviews';

        $this->getJson($path)->assertNotFound();
        $this->actingAs(User::factory()->create(), 'sanctum')->putJson($path, ['rating' => 5])->assertNotFound();
    }
}
