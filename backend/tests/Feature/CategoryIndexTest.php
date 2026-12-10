<?php

namespace Tests\Feature;

use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CategoryIndexTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_lists_only_active_categories_with_public_fields_and_pagination(): void
    {
        $first = Category::factory()->create(['name' => 'Camera', 'slug' => 'camera']);
        Category::factory()->create(['name' => 'Lens', 'slug' => 'lens']);
        Category::factory()->create(['name' => 'Hidden', 'is_active' => false]);

        $response = $this->getJson('/api/v1/categories?per_page=1');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0', [
                'id' => $first->id,
                'name' => 'Camera',
                'slug' => 'camera',
                'description' => null,
            ]);

        $this->getJson($response->json('links.next'))
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'lens')
            ->assertJsonPath('meta.current_page', 2);
    }

    public function test_invalid_pagination_returns_json_validation_errors(): void
    {
        $this->get('/api/v1/categories?page=0&per_page=101')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['page', 'per_page']);
    }
}
