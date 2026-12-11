<?php

namespace Database\Seeders;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            return;
        }

        $this->call(PhotoBoothDesktopSeeder::class);

        $cameras = Category::firstOrCreate(['slug' => 'may-anh'], ['name' => 'Máy ảnh']);
        Category::firstOrCreate(['slug' => 'phu-kien'], ['name' => 'Phụ kiện']);
        $brand = Brand::firstOrCreate(['slug' => 'thuong-hieu-demo'], ['name' => 'Thương hiệu demo']);

        Product::withTrashed()->firstOrCreate(['sku' => 'MFC-DEMO-CAMERA'], [
            'category_id' => $cameras->id,
            'brand_id' => $brand->id,
            'name' => 'Máy ảnh demo',
            'slug' => 'may-anh-demo',
            'sale_price' => 2_500_000,
        ]);
    }
}
