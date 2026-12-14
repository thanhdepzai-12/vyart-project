<?php

namespace Database\Seeders;

use App\Models\Brand;
use App\Models\Category;
use App\Models\InventoryMovement;
use App\Models\Product;
use App\Services\Catalog\CatalogCacheService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class VyartCatalogImportSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('seeders/data/vyart-catalog-2026-12.json');
        $raw = file_get_contents($path);
        if ($raw === false) {
            throw new RuntimeException("Không thể đọc tệp dữ liệu sản phẩm: {$path}");
        }

        $dataset = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);

        DB::transaction(function () use ($dataset): void {
            DB::table('product_images')->delete();
            DB::table('product_reviews')->delete();
            DB::table('carts')->update(['items' => '[]', 'updated_at' => now()]);

            $orderedProductIds = DB::table('order_items')->distinct()->pluck('product_id')->all();

            $unreferencedMovements = DB::table('inventory_movements');
            $unreferencedUnits = DB::table('inventory_units');
            $unreferencedProducts = DB::table('products');

            if ($orderedProductIds !== []) {
                $unreferencedMovements->whereNotIn('product_id', $orderedProductIds);
                $unreferencedUnits->whereNotIn('product_id', $orderedProductIds);
                $unreferencedProducts->whereNotIn('id', $orderedProductIds);
            }

            $unreferencedMovements->delete();
            $unreferencedUnits->delete();
            $unreferencedProducts->delete();

            if ($orderedProductIds !== []) {
                $referenced = DB::table('products')->whereIn('id', $orderedProductIds)->get(['id', 'slug', 'sku', 'deleted_at']);
                foreach ($referenced as $row) {
                    $newSlug = str_starts_with((string) $row->slug, 'archived-')
                        ? (string) $row->slug
                        : 'archived-'.$row->id.'-'.substr((string) $row->slug, 0, 150);
                    $newSku = str_starts_with((string) $row->sku, 'ARCHIVED-')
                        ? (string) $row->sku
                        : 'ARCHIVED-'.$row->id.'-'.substr((string) $row->sku, 0, 60);

                    DB::table('products')->where('id', $row->id)->update([
                        'deleted_at' => $row->deleted_at ?? now(),
                        'is_active' => false,
                        'is_featured' => false,
                        'stock' => 0,
                        'slug' => $newSlug,
                        'sku' => $newSku,
                        'updated_at' => now(),
                    ]);
                }
            }

            $categoryIds = [];
            foreach ($dataset['categories'] as $cat) {
                $model = Category::query()->updateOrCreate(
                    ['slug' => $cat['slug']],
                    [
                        'name' => $cat['name'],
                        'collection_type' => $cat['collection_type'],
                        'description' => $cat['description'],
                        'is_active' => true,
                    ],
                );
                $categoryIds[$cat['slug']] = $model->id;
            }

            $brandIds = [];
            foreach ($dataset['brands'] as $brand) {
                $model = Brand::query()->updateOrCreate(
                    ['slug' => $brand['slug']],
                    [
                        'name' => $brand['name'],
                        'is_active' => true,
                    ],
                );
                $brandIds[$brand['slug']] = $model->id;
            }

            foreach ($dataset['products'] as $item) {
                $product = Product::query()->create([
                    'category_id' => $categoryIds[$item['category_slug']],
                    'brand_id' => $item['brand_slug'] ? ($brandIds[$item['brand_slug']] ?? null) : null,
                    'name' => $item['name'],
                    'slug' => $item['slug'],
                    'sku' => $item['sku'],
                    'description' => $item['description'],
                    'sale_price' => $item['sale_price'],
                    'old_price' => $item['old_price'],
                    'condition' => $item['condition'],
                    'is_active' => $item['is_active'],
                    'is_featured' => $item['is_featured'],
                    'stock' => $item['stock'],
                    'sold_count' => 0,
                    'low_stock_threshold' => $item['low_stock_threshold'],
                    'specifications' => $item['specifications'],
                    'legacy_image_url' => $item['legacy_image_url'],
                ]);

                InventoryMovement::query()->create([
                    'product_id' => $product->id,
                    'actor_id' => null,
                    'delta' => $item['stock'],
                    'stock_after' => $item['stock'],
                    'reason' => 'Nhập kho danh mục sản phẩm mới',
                ]);
            }

            $activeBrandSlugs = array_keys($brandIds);
            $usedBrandIds = DB::table('products')->whereNotNull('brand_id')->distinct()->pluck('brand_id')->all();
            DB::table('brands')
                ->whereNotIn('slug', $activeBrandSlugs)
                ->when($usedBrandIds !== [], fn ($q) => $q->whereNotIn('id', $usedBrandIds))
                ->delete();
        }, 3);

        app(CatalogCacheService::class)->bumpVersion();
    }
}
