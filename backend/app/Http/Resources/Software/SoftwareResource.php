<?php

namespace App\Http\Resources\Software;

use App\Models\SoftwareLicense;
use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwarePurchase;
use App\Models\SoftwareRelease;
use App\Services\Software\LicenseService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SoftwareResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $public = rtrim((string) config('filesystems.disks.r2_public.url'), '/');

        return ['id' => $this->id] + match (true) {
            $this->resource instanceof SoftwareProduct => [
                'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description,
                'is_active' => $this->is_active, 'plans' => self::collection($this->plans),
                'cover_url' => $public && $this->cover_object_key ? $public.'/'.$this->cover_object_key : null,
                'releases' => self::collection($this->releases),
            ],
            $this->resource instanceof SoftwarePlan => [
                'name' => $this->name, 'description' => $this->description, 'kind' => $this->kind,
                'price' => $this->price, 'duration_days' => $this->duration_days,
                'features' => array_values(array_filter(
                    $this->features ?? [],
                    static fn (mixed $feature): bool => is_string($feature)
                        && ! preg_match('/^(?:Kích hoạt(?:\s+tối đa)?|tối đa)\s+\d+\s+thiết bị[.!]?$/iu', trim($feature)),
                )),
                'is_active' => $this->is_active,
                'allow_photo_storage' => (bool) ($this->allow_photo_storage ?? true),
            ],
            $this->resource instanceof SoftwareRelease => [
                'version' => $this->version, 'platform' => $this->platform, 'notes' => $this->notes,
                'product' => $this->whenLoaded('product', fn () => $this->product->name),
                'is_public_free' => $this->is_public_free, 'is_published' => $this->is_published,
            ],
            $this->resource instanceof SoftwarePurchase => [
                'code' => $this->code, 'amount' => $this->amount, 'status' => $this->status,
                'sepay' => $this->whenHas('sepay_intent_exists'),
                'plan' => $this->plan->name, 'product' => $this->plan->product->name,
                'user_name' => $this->relationLoaded('user') ? $this->user?->name : null,
                'user_email' => $this->relationLoaded('user') ? $this->user?->email : null,
                'verified_at' => $this->verified_at?->toISOString(),
                'desktop' => in_array($this->plan->product->slug, LicenseService::DESKTOP_PRODUCTS, true),
            ],
            $this->resource instanceof SoftwareLicense => [
                'plan' => $this->plan->name, 'product' => $this->plan->product->name,
                'kind' => $this->plan->kind,
                'desktop' => in_array($this->plan->product->slug, LicenseService::DESKTOP_PRODUCTS, true),
                'user_name' => $this->relationLoaded('user') ? $this->user?->name : null,
                'user_email' => $this->relationLoaded('user') ? $this->user?->email : null,
                'active' => $this->active(), 'key_issued' => $this->key_hash !== null,
                'allow_photo_storage' => (bool) ($this->plan->allow_photo_storage ?? true),
                'activated_at' => $this->activated_at?->toISOString(), 'expires_at' => $this->expires_at?->toISOString(),
                'revoked_at' => $this->revoked_at?->toISOString(),
            ],
        };
    }
}
