<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categories', function (Blueprint $table): void {
            $table->string('collection_type', 12)->default('products')->index();
        });
        DB::table('categories')->where('slug', 'phu-kien')->update(['collection_type' => 'accessories']);

        Schema::table('brands', fn (Blueprint $table) => $table->boolean('is_active')->default(true));

        Schema::table('products', function (Blueprint $table): void {
            $table->unsignedBigInteger('old_price')->nullable();
            $table->unsignedBigInteger('rental_price')->nullable();
            $table->unsignedBigInteger('rental_deposit')->default(0);
            $table->string('condition', 16)->default('new');
            $table->boolean('is_featured')->default(false);
            $table->unsignedInteger('stock')->default(0);
            $table->unsignedInteger('sold_count')->default(0);
            $table->unsignedInteger('low_stock_threshold')->default(3);
            $table->json('specifications')->nullable();
            $table->string('legacy_id', 191)->nullable();
            $table->string('legacy_collection', 16)->nullable();
            $table->text('legacy_image_url')->nullable();
            $table->unique(['legacy_collection', 'legacy_id']);
        });

        Schema::create('product_images', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('object_key', 191)->unique();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('inventory_movements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->integer('delta');
            $table->unsignedInteger('stock_after');
            $table->string('reason', 191);
            $table->timestamps();
        });

        Schema::create('inventory_units', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->string('serial', 100)->unique();
            $table->string('status', 24)->default('available');
            $table->timestamps();
            $table->index(['product_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_units');
        Schema::dropIfExists('inventory_movements');
        Schema::dropIfExists('product_images');
        Schema::table('brands', fn (Blueprint $table) => $table->dropColumn('is_active'));
        Schema::table('products', function (Blueprint $table): void {
            $table->dropUnique(['legacy_collection', 'legacy_id']);
            $table->dropColumn(['old_price', 'rental_price', 'rental_deposit', 'condition', 'is_featured', 'stock',
                'sold_count', 'low_stock_threshold', 'specifications', 'legacy_id', 'legacy_collection', 'legacy_image_url']);
        });
        Schema::table('categories', function (Blueprint $table): void {
            $table->dropIndex(['collection_type']);
            $table->dropColumn('collection_type');
        });
    }
};
