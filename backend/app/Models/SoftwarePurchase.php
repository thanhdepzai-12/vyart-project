<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['user_id', 'software_plan_id', 'code', 'amount', 'kind', 'duration_days', 'device_limit', 'status', 'verified_by', 'verified_at'])]
class SoftwarePurchase extends Model
{
    protected function casts(): array
    {
        return ['amount' => 'integer', 'duration_days' => 'integer', 'device_limit' => 'integer', 'verified_at' => 'datetime'];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SoftwarePlan::class, 'software_plan_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function sepayIntent(): HasOne
    {
        return $this->hasOne(SepayIntent::class, 'source')->where('scope_id', 'platform')->where('kind', 'software');
    }
}
