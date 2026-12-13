<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('photobooth_sessions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->foreignId('frame_id')
                ->constrained('photobooth_frames')
                ->restrictOnDelete();
            $table->json('frame_config_snapshot');
            $table->string('session_token_hash', 64)->unique();
            $table->string('status', 32)->default('started')->index();
            $table->timestamp('created_at')->useCurrent()->index();
            $table->timestamp('completed_at')->nullable()->index();

            $table->index(['frame_id', 'status']);
            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('photobooth_sessions');
    }
};
