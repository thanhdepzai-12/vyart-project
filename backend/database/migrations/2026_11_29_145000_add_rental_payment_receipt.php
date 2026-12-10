<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rental_orders', function (Blueprint $table): void {
            $table->timestamp('rent_paid_at')->nullable()->index();
            $table->foreignId('rent_paid_by')->nullable()->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('rental_orders', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('rent_paid_by');
            $table->dropIndex(['rent_paid_at']);
            $table->dropColumn('rent_paid_at');
        });
    }
};
