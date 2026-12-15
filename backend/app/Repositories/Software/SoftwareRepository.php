<?php

namespace App\Repositories\Software;

use App\Models\SoftwareDownload;
use App\Models\SoftwareLicense;
use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwarePurchase;
use App\Models\SoftwareRelease;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

class SoftwareRepository
{
    public function catalog(bool $admin, ?string $slug = null): LengthAwarePaginator
    {
        return SoftwareProduct::query()->when(! $admin, fn (Builder $query) => $query->where('is_active', true))
            ->when($slug !== null, fn (Builder $query) => $query->where('slug', $slug))
            ->with([
                'plans' => fn ($plans) => ($admin ? $plans : $plans->where('is_active', true))->orderBy('price')->orderBy('id'),
                'releases' => fn ($releases) => $admin ? $releases : $releases->where('is_published', true),
            ])->latest('id')->paginate(24);
    }

    public function saveProduct(?int $id, array $data): SoftwareProduct
    {
        $product = $id ? SoftwareProduct::query()->findOrFail($id) : new SoftwareProduct;
        $product->fill($data)->save();

        return $product->load(['plans', 'releases']);
    }

    public function lockProduct(int $id): SoftwareProduct
    {
        return SoftwareProduct::query()->lockForUpdate()->findOrFail($id);
    }

    public function primaryDesktopProduct(): SoftwareProduct
    {
        $product = SoftwareProduct::query()->firstOrCreate(
            ['slug' => 'myfcam-photobooth-desktop'],
            [
                'name' => 'MYFCam Photo Booth Desktop',
                'description' => 'Ứng dụng Photo Booth dành cho Windows.',
                'is_active' => true,
            ],
        );
        if (! $product->is_active) {
            $product->update(['is_active' => true]);
        }

        return $product;
    }

    public function createPlan(int $productId, array $data): SoftwarePlan
    {
        return SoftwareProduct::query()->findOrFail($productId)->plans()->create($data)->refresh();
    }

    public function savePlanByKind(int $productId, array $data): SoftwarePlan
    {
        $product = $this->lockProduct($productId);
        $matches = $product->plans()->where('kind', $data['kind'])->lockForUpdate()->limit(2)->get();
        abort_if($matches->count() > 1, 409, 'Có nhiều gói cùng loại. Hãy chọn gói cần sửa.');

        $plan = $matches->first() ?? $product->plans()->make();
        $plan->fill($data);
        $product->plans()->save($plan);

        return $plan->refresh();
    }

    public function updatePlan(int $planId, array $data, ?int $productId = null): SoftwarePlan
    {
        $plan = SoftwarePlan::query()
            ->when($productId !== null, fn (Builder $query) => $query->where('software_product_id', $productId))
            ->lockForUpdate()
            ->findOrFail($planId);
        abort_if(
            isset($data['software_product_id']) && (int) $plan->software_product_id !== $data['software_product_id'] && $this->planInUse($planId),
            409,
            'Gói đã có giao dịch hoặc bản quyền và cần giữ liên kết với phần mềm hiện tại.',
        );
        $plan->fill($data)->save();

        return $plan->refresh();
    }

    private function planInUse(int $planId): bool
    {
        return SoftwarePurchase::query()->where('software_plan_id', $planId)->exists()
            || SoftwareLicense::query()->where('software_plan_id', $planId)->exists();
    }

    public function deletePlan(int $planId): void
    {
        $plan = SoftwarePlan::query()->lockForUpdate()->findOrFail($planId);
        abort_if($this->planInUse($planId), 409, 'Gói đã có giao dịch hoặc bản quyền, vui lòng tắt mở bán thay vì xóa.');
        $plan->delete();
    }

    public function addRelease(int $productId, array $data): SoftwareRelease
    {
        return SoftwareProduct::query()->findOrFail($productId)->releases()->create($data)->refresh();
    }

    public function publish(int $id, bool $published): SoftwareRelease
    {
        $release = SoftwareRelease::query()->findOrFail($id);
        $release->update(['is_published' => $published]);

        return $release;
    }

    public function lockRelease(int $id): SoftwareRelease
    {
        return SoftwareRelease::query()->lockForUpdate()->findOrFail($id);
    }

    public function deleteReleaseRecord(SoftwareRelease $release): void
    {
        SoftwareDownload::query()->where('software_release_id', $release->id)->delete();
        $release->delete();
    }

    /** @return list<string> */
    public function allReleaseObjectKeys(): array
    {
        return SoftwareRelease::query()->pluck('object_key')->filter()->values()->all();
    }

    public function plan(int $id): SoftwarePlan
    {
        return SoftwarePlan::query()->where('is_active', true)->whereHas('product', fn ($product) => $product->where('is_active', true))->findOrFail($id);
    }

    public function lockUser(int $id): User
    {
        return User::query()->lockForUpdate()->findOrFail($id);
    }

    public function pending(int $userId, int $planId): ?SoftwarePurchase
    {
        return SoftwarePurchase::query()->where('user_id', $userId)->where('software_plan_id', $planId)
            ->where('status', 'unpaid')->latest('id')->first();
    }

    public function byCheckoutKey(int $userId, string $key): ?SoftwarePurchase
    {
        return SoftwarePurchase::query()->where('user_id', $userId)
            ->where('id', DB::table('software_checkout_requests')->select('purchase_id')
                ->where('user_id', $userId)->where('checkout_key', $key))->first();
    }

    public function rememberCheckout(SoftwarePurchase $purchase, ?string $key): SoftwarePurchase
    {
        if ($key !== null) {
            DB::table('software_checkout_requests')->insert([
                'user_id' => $purchase->user_id, 'checkout_key' => $key, 'purchase_id' => $purchase->id,
            ]);
        }

        return $purchase;
    }

    public function purchases(?int $userId): LengthAwarePaginator
    {
        return SoftwarePurchase::query()->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['plan.product', 'user'])->withExists('sepayIntent')->latest('id')->paginate(30);
    }

    public function hasPaidPurchase(int $userId, int $planId): bool
    {
        return SoftwarePurchase::query()->where('user_id', $userId)->where('software_plan_id', $planId)
            ->where('status', 'paid')->exists();
    }

    public function hasIssuedDesktopLicense(int $userId, array $slugs): bool
    {
        return $this->activeLicenses($userId)->whereNotNull('key_hash')
            ->whereHas('plan.product', fn ($product) => $product->where('is_active', true)->whereIn('slug', $slugs))
            ->whereExists(function ($query): void {
                $query->from('software_purchases')
                    ->whereColumn('software_purchases.user_id', 'software_licenses.user_id')
                    ->whereColumn('software_purchases.software_plan_id', 'software_licenses.software_plan_id')
                    ->where('status', 'paid');
            })->exists();
    }

    public function desktopPinLicense(string $keyHash, string $deviceHash): ?SoftwareLicense
    {
        return SoftwareLicense::query()->where('key_hash', $keyHash)
            ->whereRelation('user', 'disabled_at', null)
            ->whereHas('activations', fn ($query) => $query->where('device_hash', $deviceHash))
            ->whereHas('plan.product', fn ($query) => $query->where('is_active', true)
                ->whereIn('slug', ['myfcam-photobooth-desktop', 'photobooth-pro']))
            ->first();
    }

    public function purchase(int $id, ?int $userId = null, bool $lock = false): SoftwarePurchase
    {
        return SoftwarePurchase::query()->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->when($lock, fn ($query) => $query->lockForUpdate())->with(['plan.product', 'user'])->findOrFail($id);
    }

    public function createPurchase(array $data): SoftwarePurchase
    {
        return SoftwarePurchase::query()->create($data)->load(['plan.product', 'user']);
    }

    public function verifyPurchase(SoftwarePurchase $purchase, ?int $actor): SoftwarePurchase
    {
        $purchase->update(['status' => 'paid', 'verified_by' => $actor, 'verified_at' => now()]);

        return $purchase;
    }

    public function licenses(?int $userId): LengthAwarePaginator
    {
        return SoftwareLicense::query()->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['plan.product', 'user'])->latest('id')->paginate(30);
    }

    public function license(int $id, ?int $userId = null): SoftwareLicense
    {
        return SoftwareLicense::query()->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['plan.product', 'user'])->lockForUpdate()->findOrFail($id);
    }

    public function licenseForPlan(int $userId, int $planId): ?SoftwareLicense
    {
        return SoftwareLicense::query()->where('user_id', $userId)->where('software_plan_id', $planId)->lockForUpdate()->first();
    }

    public function saveLicense(?SoftwareLicense $license, array $data): SoftwareLicense
    {
        $license ??= new SoftwareLicense;
        $license->fill($data)->save();

        return $license->load('plan.product');
    }

    public function lockByKeyHash(string $hash): ?SoftwareLicense
    {
        return SoftwareLicense::query()->where('key_hash', $hash)->with('plan.product', 'user')->lockForUpdate()->first();
    }

    public function activateDevice(SoftwareLicense $license, string $hash): void
    {
        $license->activations()->firstOrCreate(['device_hash' => $hash]);
    }

    public function desktopPhotoLicense(string $keyHash, string $deviceHash, bool $localGallery = false): ?SoftwareLicense
    {
        return SoftwareLicense::query()->where('key_hash', $keyHash)->whereNull('revoked_at')
            ->whereRelation('user', 'disabled_at', null)
            ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->whereHas('activations', fn ($query) => $query->where('device_hash', $deviceHash))
            ->whereHas('plan', fn ($plan) => $plan
                ->when(! $localGallery, fn ($query) => $query->where('allow_photo_storage', true))
                ->whereHas('product', fn ($product) => $product
                    ->whereIn('slug', ['myfcam-photobooth-desktop', 'photobooth-pro'])
                    ->where('is_active', true)))
            ->whereExists(function ($query) use ($localGallery): void {
                $query->from('software_purchases')
                    ->whereColumn('software_purchases.user_id', 'software_licenses.user_id')
                    ->whereColumn('software_purchases.software_plan_id', 'software_licenses.software_plan_id')
                    ->where('status', 'paid')
                    ->when($localGallery, fn ($q) => $q->where(fn ($amount) => $amount
                        ->where('amount', '>', 0)
                        ->orWhere(fn ($trial) => $trial->where('amount', 0)->whereIn('kind', ['free', 'trial']))));
            })->first();
    }

    public function release(int $id): SoftwareRelease
    {
        return SoftwareRelease::query()->where('is_published', true)
            ->whereHas('product', fn ($query) => $query->where('is_active', true))->findOrFail($id);
    }

    public function downloadableReleases(int $userId): LengthAwarePaginator
    {
        $licensedProducts = SoftwarePlan::query()->select('software_product_id')
            ->whereIn('id', $this->activeLicenses($userId)->select('software_plan_id'));

        return SoftwareRelease::query()->where('is_published', true)
            ->whereHas('product', fn ($query) => $query->where('is_active', true))
            ->where(fn ($query) => $query->where('is_public_free', true)
                ->orWhereIn('software_product_id', $licensedProducts))
            ->with('product:id,name')->latest('id')->paginate(24);
    }

    public function activeLicense(int $productId, int $userId): ?SoftwareLicense
    {
        return $this->activeLicenses($userId)
            ->whereHas('plan', fn ($plan) => $plan->where('software_product_id', $productId))->first();
    }

    private function activeLicenses(int $userId): Builder
    {
        return SoftwareLicense::query()->where('user_id', $userId)->whereNull('revoked_at')
            ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()));
    }

    public function recordDownload(int $userId, SoftwareRelease $release, ?SoftwareLicense $license): SoftwareDownload
    {
        return SoftwareDownload::query()->create([
            'user_id' => $userId, 'software_release_id' => $release->id, 'software_license_id' => $license?->id,
        ]);
    }
}
