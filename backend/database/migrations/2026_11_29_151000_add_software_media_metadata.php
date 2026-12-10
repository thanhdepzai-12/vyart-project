<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('software_products', fn (Blueprint $table) => $table->string('cover_object_key')->nullable());
        Schema::table('software_releases', fn (Blueprint $table) => $table->string('file_name')->nullable());
    }

    public function down(): void
    {
        Schema::table('software_releases', fn (Blueprint $table) => $table->dropColumn('file_name'));
        Schema::table('software_products', fn (Blueprint $table) => $table->dropColumn('cover_object_key'));
    }
};
