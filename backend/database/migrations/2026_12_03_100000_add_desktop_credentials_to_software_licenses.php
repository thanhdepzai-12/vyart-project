<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('software_licenses', function (Blueprint $table): void {
            $table->text('desktop_access_key')->nullable();
            $table->text('desktop_admin_pin')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('software_licenses', function (Blueprint $table): void {
            $table->dropColumn(['desktop_access_key', 'desktop_admin_pin']);
        });
    }
};
