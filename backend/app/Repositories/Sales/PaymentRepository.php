<?php

namespace App\Repositories\Sales;

use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\PaymentProof;

class PaymentRepository
{
    public function changeStatus(Payment $payment, string $status, ?int $actorId, bool $verified = false): Payment
    {
        $changes = ['status' => $status];
        if ($verified) {
            $changes += ['verified_by' => $actorId, 'verified_at' => now()];
        }
        $payment->update($changes);
        PaymentEvent::query()->create(['payment_id' => $payment->id, 'status' => $status, 'actor_id' => $actorId]);

        return $payment;
    }

    public function addProof(Payment $payment, string $key): PaymentProof
    {
        return $payment->proofs()->create(['object_key' => $key]);
    }

    public function proof(Payment $payment, int $id): PaymentProof
    {
        return $payment->proofs()->findOrFail($id);
    }
}
