<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('software_checkout_requests', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('checkout_key');
            $table->foreignId('purchase_id')->constrained('software_purchases')->cascadeOnDelete();
            $table->primary(['user_id', 'checkout_key']);
        });
        Schema::table('orders', function (Blueprint $table): void {
            $table->char('checkout_fingerprint', 64)->nullable();
        });
        Schema::create('sepay_scopes', function (Blueprint $table): void {
            $table->string('id', 40)->primary();
            $table->unsignedBigInteger('active_id')->nullable();
            $table->unsignedBigInteger('draft_id')->nullable();
        });
        Schema::create('sepay_connections', function (Blueprint $table): void {
            $table->id();
            $table->string('scope_id', 40)->index();
            $table->foreign('scope_id')->references('id')->on('sepay_scopes');
            $table->foreignId('user_id')->constrained();
            $table->uuid('public_id')->unique();
            $table->string('mode', 8);
            $table->string('status', 12)->default('draft');
            $table->string('bank', 16);
            $table->string('account', 40);
            $table->string('holder', 120);
            $table->string('va', 40)->nullable();
            $table->string('va_kind', 8)->nullable();
            $table->text('signing_secret');
            $table->char('otp_digest', 64)->nullable();
            $table->unsignedTinyInteger('otp_attempts')->default(0);
            $table->timestamp('otp_sent_at')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('tested_at')->nullable();
            $table->timestamp('last_webhook_at')->nullable();
            $table->timestamp('last_transaction_at')->nullable();
            $table->timestamps();
        });
        Schema::create('sepay_intents', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('connection_id')->constrained('sepay_connections');
            $table->string('scope_id', 40);
            $table->string('kind', 24);
            $table->string('source', 64);
            $table->foreignId('buyer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('label', 140);
            $table->char('code', 15)->unique();
            $table->unsignedBigInteger('amount');
            $table->char('currency', 3)->default('VND');
            $table->string('state', 16)->default('waiting');
            $table->json('recipient');
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('retry_at')->nullable();
            $table->timestamp('expires_at');
            $table->timestamps();
            $table->unique(['scope_id', 'kind', 'source']);
            $table->index(['state', 'retry_at']);
            $table->index(['scope_id', 'created_at']);
        });
        Schema::create('sepay_receipts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('intent_id')->constrained('sepay_intents');
            $table->foreignId('connection_id')->constrained('sepay_connections');
            $table->string('scope_id', 40);
            $table->string('mode', 8);
            $table->string('transaction_id', 24);
            $table->string('reference', 96)->nullable();
            $table->unsignedBigInteger('amount');
            $table->timestamp('transferred_at');
            $table->string('status', 24);
            $table->timestamps();
            $table->unique(['scope_id', 'mode', 'transaction_id'], 'sepay_receipt_identity');
            $table->index(['scope_id', 'status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sepay_receipts');
        Schema::dropIfExists('sepay_intents');
        Schema::dropIfExists('sepay_connections');
        Schema::dropIfExists('sepay_scopes');
        Schema::table('orders', function (Blueprint $table): void {
            $table->dropColumn('checkout_fingerprint');
        });
        Schema::dropIfExists('software_checkout_requests');
    }
};
