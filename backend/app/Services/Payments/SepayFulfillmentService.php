<?php

namespace App\Services\Payments;

use App\Repositories\Payments\SepayRepository;
use App\Services\Software\LicenseService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class SepayFulfillmentService
{
    public function __construct(
        private readonly SepayRepository $sepay,
        private readonly LicenseService $licenses,
    ) {}

    public function process(): int
    {
        $completed = 0;
        foreach ($this->sepay->fulfillmentIds() as $id) {
            try {
                $completed += (int) DB::transaction(function () use ($id): bool {
                    $intent = $this->sepay->lockIntent($id);
                    if ($intent?->state !== 'received' || $intent->retry_at?->isFuture()) {
                        return false;
                    }
                    $this->licenses->completeSepayPurchase($intent);
                    $intent->update(['state' => 'paid', 'retry_at' => null]);

                    return true;
                }, 3);
            } catch (Throwable $error) {
                Log::warning('SePay fulfillment will be retried.', ['intent_id' => $id, 'error_type' => $error::class]);
                DB::transaction(function () use ($id): void {
                    $intent = $this->sepay->lockIntent($id);
                    if ($intent?->state === 'received') {
                        $attempts = $intent->attempts + 1;
                        $intent->update(['attempts' => $attempts, 'state' => $attempts >= 10 ? 'review' : 'received',
                            'retry_at' => now()->addMinutes(min(60, $attempts * 2))]);
                    }
                }, 3);
            }
        }

        return $completed;
    }
}
