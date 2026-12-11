<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('carts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->json('items');
            $table->timestamps();
        });
        Schema::create('orders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->uuid('checkout_key');
            $table->string('code', 32)->unique();
            $table->string('status', 24)->default('pending')->index();
            $table->unsignedBigInteger('total_amount');
            $table->json('customer_info');
            $table->timestamps();
            $table->unique(['user_id', 'checkout_key']);
        });
        Schema::create('order_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->string('title');
            $table->string('collection_type', 16);
            $table->text('image_url')->nullable();
            $table->unsignedBigInteger('unit_price');
            $table->unsignedInteger('quantity');
        });
        Schema::create('order_status_histories', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 24);
            $table->timestamps();
        });
        Schema::create('payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->unique()->constrained()->restrictOnDelete();
            $table->string('method', 24);
            $table->string('status', 24)->default('unpaid');
            $table->unsignedBigInteger('amount');
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
        });
        Schema::create('payment_proofs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_id')->constrained()->restrictOnDelete();
            $table->string('object_key')->unique();
            $table->timestamps();
        });
        Schema::create('payment_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 24);
            $table->timestamps();
        });
        Schema::table('inventory_units', function (Blueprint $table): void {
            $table->foreignId('sale_order_id')->nullable()->constrained('orders')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('inventory_units', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('sale_order_id');
        });
        foreach (['payment_events', 'payment_proofs', 'payments', 'order_status_histories', 'order_items', 'orders', 'carts'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
