<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('desktop_photos', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('upload_id');
            $table->string('object_key', 255)->unique();
            $table->unsignedBigInteger('file_size');
            $table->date('photo_date');
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['user_id', 'upload_id']);
            $table->index(['user_id', 'photo_date', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('desktop_photos');
    }
};
