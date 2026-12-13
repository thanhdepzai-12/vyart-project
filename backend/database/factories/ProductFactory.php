<?php

namespace Database\Factories;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Product> */
class ProductFactory extends Factory
{
    public function definition(): array
    {
        return [
            'category_id' => Category::factory(),
            'brand_id' => Brand::factory(),
            'name' => fake()->words(3, true),
            'slug' => fake()->unique()->slug(3),
            'sku' => fake()->unique()->bothify('MFC-####-??'),
            'sale_price' => 2_500_000,
            'is_active' => true,
        ];
    }
}
