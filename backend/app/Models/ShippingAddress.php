<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShippingAddress extends Model
{
    protected $fillable = ['user_id', 'full_name', 'phone', 'province', 'ward', 'street', 'detail', 'is_default'];

    protected function casts(): array
    {
        return ['is_default' => 'boolean'];
    }

    public function formatted(): string
    {
        return implode(', ', array_filter(
            [$this->detail, $this->street, $this->ward, $this->province],
            fn (?string $part): bool => $part !== null && $part !== '',
        ));
    }
}
