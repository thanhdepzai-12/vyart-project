<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->boolean('password_configured')->default(true);
        });

        // The original Google sign-up created and verified the user and linked Google
        // together. The password update and recovery flows both set a remember token.
        DB::table('users')
            ->whereNull('remember_token')
            ->whereColumn('users.created_at', 'users.email_verified_at')
            ->whereExists(function ($query): void {
                $query->selectRaw('1')->from('social_accounts')
                    ->whereColumn('social_accounts.user_id', 'users.id')
                    ->where('social_accounts.provider', 'google')
                    ->whereColumn('social_accounts.created_at', 'users.created_at');
            })
            ->update(['password_configured' => false]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('password_configured');
        });
    }
};
