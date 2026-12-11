<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('software_products', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(false)->index();
            $table->timestamps();
        });
        Schema::create('software_plans', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('software_product_id')->constrained()->restrictOnDelete();
            $table->string('name');
            $table->string('kind', 16);
            $table->unsignedBigInteger('price');
            $table->unsignedSmallInteger('duration_days')->nullable();
            $table->unsignedSmallInteger('device_limit')->default(1);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['software_product_id', 'kind']);
        });
        Schema::create('software_releases', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('software_product_id')->constrained()->restrictOnDelete();
            $table->string('version', 48);
            $table->string('platform', 24);
            $table->string('object_key')->unique();
            $table->text('notes')->nullable();
            $table->boolean('is_public_free')->default(false);
            $table->boolean('is_published')->default(false);
            $table->timestamps();
            $table->unique(['software_product_id', 'version', 'platform']);
        });
        Schema::create('software_purchases', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('software_plan_id')->constrained()->restrictOnDelete();
            $table->string('code', 32)->unique();
            $table->unsignedBigInteger('amount');
            $table->string('kind', 16);
            $table->unsignedSmallInteger('duration_days')->nullable();
            $table->unsignedSmallInteger('device_limit');
            $table->string('status', 20)->default('unpaid')->index();
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
        });
        Schema::create('software_licenses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('software_plan_id')->constrained()->restrictOnDelete();
            $table->string('key_hash', 64)->nullable()->unique();
            $table->unsignedSmallInteger('device_limit');
            $table->timestamp('activated_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'software_plan_id']);
        });
        Schema::create('software_activations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('software_license_id')->constrained()->cascadeOnDelete();
            $table->string('device_hash', 64);
            $table->timestamps();
            $table->unique(['software_license_id', 'device_hash'], 'software_license_device_unique');
        });
        Schema::create('software_downloads', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('software_release_id')->constrained()->restrictOnDelete();
            $table->foreignId('software_license_id')->nullable()->constrained()->restrictOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['software_downloads', 'software_activations', 'software_licenses', 'software_purchases',
            'software_releases', 'software_plans', 'software_products'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
