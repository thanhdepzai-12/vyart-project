<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rental_orders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->foreignId('inventory_unit_id')->constrained()->restrictOnDelete();
            $table->string('code', 32)->unique();
            $table->string('product_name');
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->dateTime('hold_expires_at');
            $table->string('status', 24)->default('pending')->index();
            $table->unsignedBigInteger('daily_rate');
            $table->unsignedBigInteger('rental_amount');
            $table->unsignedBigInteger('deposit_amount');
            $table->unsignedBigInteger('deposit_received')->default(0);
            $table->unsignedBigInteger('deposit_refunded')->default(0);
            $table->unsignedBigInteger('late_fee')->default(0);
            $table->unsignedBigInteger('damage_fee')->default(0);
            $table->dateTime('returned_at')->nullable();
            $table->timestamps();
            $table->index(['inventory_unit_id', 'status', 'starts_at', 'ends_at']);
        });
        Schema::create('rental_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('rental_order_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('type', 24);
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rental_events');
        Schema::dropIfExists('rental_orders');
    }
};
