<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_emails', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('kind', 16);
            $table->unsignedBigInteger('source_id');
            $table->longText('message')->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('first_attempt_at')->nullable();
            $table->timestamp('retry_at');
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->string('provider_id', 128)->nullable();
            $table->unsignedSmallInteger('last_http_status')->nullable();
            $table->unique(['kind', 'source_id']);
            $table->index(['sent_at', 'failed_at', 'retry_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_emails');
    }
};
