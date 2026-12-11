<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('software_plans', function (Blueprint $table): void {
            $table->string('description', 500)->nullable()->after('name');
            $table->json('features')->nullable()->after('device_limit');
            $table->index('software_product_id', 'software_plans_software_product_id_index');
        });

        Schema::table('software_plans', function (Blueprint $table): void {
            $table->dropUnique(['software_product_id', 'kind']);
        });
    }

    public function down(): void
    {
        Schema::table('software_plans', function (Blueprint $table): void {
            $table->unique(['software_product_id', 'kind']);
        });

        Schema::table('software_plans', function (Blueprint $table): void {
            $table->dropIndex('software_plans_software_product_id_index');
            $table->dropColumn(['description', 'features']);
        });
    }
};
