<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'disabled_at')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->timestamp('disabled_at')->nullable();
                $table->string('session_version', 32)->nullable();
            });
        }

        DB::transaction(fn () => $this->retireAccounts());

        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            DB::statement("ALTER TABLE users MODIFY role ENUM('customer', 'admin') NOT NULL DEFAULT 'customer'");
        } else {
            Schema::table('users', fn (Blueprint $table) => $table->enum('role', ['customer', 'admin'])->default('customer')->change());
        }
        Schema::dropIfExists('staff_permissions');
        Schema::dropIfExists('permissions');
    }

    public function down(): void
    {
        throw new RuntimeException('Restore the pre-migration database backup to recover retired accounts.');
    }

    private function retireAccounts(): void
    {
        $accounts = DB::table('users')->where('role', 'staff')->orderBy('id')->lockForUpdate()->get();
        $ids = $accounts->pluck('id');
        $emails = $accounts->pluck('email');
        $snapshot = ['users' => $accounts];
        foreach (['staff_permissions', 'permissions'] as $table) {
            if (Schema::hasTable($table)) {
                $snapshot[$table] = DB::table($table)->get();
            }
        }
        if ($ids->isEmpty() && collect($snapshot)->every(fn ($rows) => $rows->isEmpty())) {
            return;
        }

        $sessions = DB::connection(config('session.connection'))->table(config('session.table'))->whereIn('user_id', $ids);
        $hasTokens = Schema::hasTable('personal_access_tokens');
        $hasResets = Schema::hasTable('password_reset_tokens');
        $tokens = $hasTokens ? DB::table('personal_access_tokens')->where('tokenable_type', (new User)->getMorphClass())->whereIn('tokenable_id', $ids) : null;
        $resets = $hasResets ? DB::table('password_reset_tokens')->whereIn('email', $emails) : null;
        $resetCodes = DB::table('password_reset_codes')->whereIn('user_id', $ids);
        $databaseSessions = config('session.driver') === 'database';
        $snapshot['sessions'] = $databaseSessions ? $sessions->get() : [];
        $snapshot['personal_access_tokens'] = $tokens ? $tokens->get() : [];
        $snapshot['password_reset_tokens'] = $resets ? $resets->get() : [];
        $snapshot['password_reset_codes'] = $resetCodes->get();
        $snapshot['social_accounts'] = DB::table('social_accounts')->whereIn('user_id', $ids)->get();
        $this->backup($snapshot);

        if ($databaseSessions) {
            $sessions->delete();
        }
        $tokens?->delete();
        $resets?->delete();
        $resetCodes->delete();

        // Business references include cascade and SET NULL keys, which would otherwise lose history.
        $references = $ids->isEmpty() ? [] : $this->userReferences();
        foreach ($accounts as $account) {
            if ($this->hasCustomerHistory($account->id)) {
                DB::table('users')->where('id', $account->id)->update([
                    'role' => 'customer', 'remember_token' => null, 'session_version' => Str::random(32),
                ]);
            } elseif ($this->hasHistoricalReferences($account->id, $references)) {
                DB::table('users')->where('id', $account->id)->update([
                    'role' => 'customer', 'disabled_at' => now(), 'remember_token' => null,
                    'password' => Hash::make(Str::random(64)),
                ]);
            } else {
                DB::table('users')->where('id', $account->id)->delete();
            }
        }
    }

    private function hasCustomerHistory(int $id): bool
    {
        foreach (['orders', 'rental_orders', 'software_purchases', 'software_licenses', 'shipping_addresses',
            'product_reviews', 'photobooth_sessions', 'photobooth_photos', 'desktop_photos'] as $table) {
            if (Schema::hasTable($table) && DB::table($table)->where('user_id', $id)->exists()) {
                return true;
            }
        }

        $events = DB::table('audit_logs')->where('target_type', User::class)->where('target_id', $id);

        return (clone $events)->where('action', 'staff.permissions_updated')->exists()
            && ! (clone $events)->where('action', 'staff.created')->exists();
    }

    private function userReferences(): array
    {
        $references = [];
        foreach (Schema::getTableListing(schemaQualified: false) as $table) {
            if (in_array($table, ['sessions', config('session.table'), 'password_reset_codes', 'social_accounts', 'staff_permissions'], true)) {
                continue;
            }
            foreach (Schema::getForeignKeys($table) as $foreignKey) {
                if ($foreignKey['foreign_table'] === 'users' && $foreignKey['foreign_columns'] === ['id']) {
                    $references[] = [$table, $foreignKey['columns'][0]];
                }
            }
        }

        return $references;
    }

    private function hasHistoricalReferences(int $id, array $references): bool
    {
        foreach ($references as [$table, $column]) {
            if (DB::table($table)->where($column, $id)->exists()) {
                return true;
            }
        }

        // Creation-only logs already store their target and display text independently of a user row.
        return DB::table('audit_logs')->where('target_type', User::class)->where('target_id', $id)
            ->where('action', '!=', 'staff.created')->exists();
    }

    private function backup(array $snapshot): void
    {
        $directory = storage_path('app/private/retired-staff');
        if (! is_dir($directory) && ! mkdir($directory, 0700, true) && ! is_dir($directory)) {
            throw new RuntimeException('Unable to create the private pre-migration backup directory.');
        }
        $file = $directory.'/'.now()->format('Ymd-His').'-'.Str::uuid().'.enc';
        $payload = Crypt::encryptString(json_encode($snapshot, JSON_THROW_ON_ERROR));
        $oldMask = umask(0077);
        try {
            if (file_put_contents($file, $payload, LOCK_EX) !== strlen($payload)) {
                throw new RuntimeException('Unable to save the pre-migration backup.');
            }
        } finally {
            umask($oldMask);
        }
    }
};
