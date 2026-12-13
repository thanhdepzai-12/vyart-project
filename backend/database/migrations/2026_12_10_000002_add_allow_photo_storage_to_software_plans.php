<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('software_plans', function (Blueprint $table): void {
            $table->boolean('allow_photo_storage')->default(true)->after('is_active');
        });
    }

    public function down(): void
    {
        Schema::table('software_plans', function (Blueprint $table): void {
            $table->dropColumn('allow_photo_storage');
        });
    }
};
