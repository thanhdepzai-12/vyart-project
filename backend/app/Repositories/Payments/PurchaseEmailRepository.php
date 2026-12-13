<?php

namespace App\Repositories\Payments;

use App\Models\PurchaseEmail;

class PurchaseEmailRepository
{
    public function record(string $kind, int $source, array $message): void
    {
        PurchaseEmail::query()->firstOrCreate(['kind' => $kind, 'source_id' => $source], [
            'message' => $message, 'retry_at' => now(),
        ]);
    }

    public function dueIds(): array
    {
        return PurchaseEmail::query()->whereNull('sent_at')->whereNull('failed_at')
            ->where('retry_at', '<=', now())->orderBy('retry_at')->limit(20)->pluck('id')->all();
    }

    public function lockPending(string $id): ?PurchaseEmail
    {
        return PurchaseEmail::query()->whereNull('sent_at')->whereNull('failed_at')
            ->where('retry_at', '<=', now())->lockForUpdate()->find($id);
    }
}
