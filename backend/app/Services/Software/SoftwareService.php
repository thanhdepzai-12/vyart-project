<?php

namespace App\Services\Software;

use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwareRelease;
use App\Repositories\Software\SoftwareRepository;
use App\Services\Storage\AssetStorage;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SoftwareService
{
    public function __construct(
        private readonly SoftwareRepository $software,
        private readonly AssetStorage $assets,
    ) {}

    public function index(bool $admin, ?string $slug = null): LengthAwarePaginator
    {
        return $this->software->catalog($admin, $slug);
    }

    public function save(?int $id, array $attributes): SoftwareProduct
    {
        try {
            return $this->software->saveProduct($id, $attributes);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['slug' => 'Đường dẫn đã tồn tại.']);
        }
    }

    public function createAccessKeyPlan(array $data): SoftwarePlan
    {
        $attributes = $this->normalizePlan($data, allowReassign: false);

        return DB::transaction(function () use ($attributes): SoftwarePlan {
            $product = $this->software->primaryDesktopProduct();

            return $this->software->createPlan($product->id, $attributes);
        }, 3);
    }

    public function plan(int $id, array $data, bool $create = false): SoftwarePlan
    {
        $planId = isset($data['plan_id']) ? (int) $data['plan_id'] : null;
        $attributes = $this->normalizePlan($data, allowReassign: $planId !== null);

        return DB::transaction(function () use ($id, $planId, $attributes, $create): SoftwarePlan {
            if ($planId !== null) {
                return $this->software->updatePlan($planId, $attributes, $id);
            }

            return $create
                ? $this->software->createPlan($id, $attributes)
                : $this->software->savePlanByKind($id, $attributes);
        }, 3);
    }

    public function updatePlan(int $planId, array $data): SoftwarePlan
    {
        $attributes = $this->normalizePlan($data, allowReassign: true);

        return DB::transaction(fn (): SoftwarePlan => $this->software->updatePlan($planId, $attributes), 3);
    }

    public function deletePlan(int $planId): void
    {
        DB::transaction(function () use ($planId): void {
            $this->software->deletePlan($planId);
        }, 3);
    }

    private function normalizePlan(array $data, bool $allowReassign): array
    {
        if (in_array($data['kind'], ['free', 'trial'], true) !== ((int) $data['price'] === 0)) {
            throw ValidationException::withMessages(['price' => 'Gói miễn phí hoặc dùng thử phải có giá 0đ; gói trả phí phải có giá lớn hơn 0đ.']);
        }
        $rawDuration = $data['duration_days'] ?? null;
        $positiveDuration = $rawDuration !== null && (int) $rawDuration > 0 ? (int) $rawDuration : null;
        $data['duration_days'] = match ($data['kind']) {
            'monthly' => $positiveDuration ?? 30,
            'yearly' => $positiveDuration ?? 365,
            'trial', 'free' => $positiveDuration,
            default => null,
        };
        $data['allow_photo_storage'] = array_key_exists('allow_photo_storage', $data) && $data['allow_photo_storage'] !== null
            ? (bool) $data['allow_photo_storage']
            : true;
        if (($data['features'] ?? null) === []) {
            $data['features'] = null;
        }
        if ($allowReassign && ! empty($data['target_product_id'])) {
            $data['software_product_id'] = (int) $data['target_product_id'];
        }
        unset($data['plan_id'], $data['target_product_id']);

        return $data;
    }

    public function release(int $id, UploadedFile $file, array $data): SoftwareRelease
    {
        $privateR2 = config('filesystems.disks.r2_private');
        $disk = (empty($privateR2['key']) || empty($privateR2['secret'])) ? 'local' : 'r2_private';
        $key = $this->assets->store($file, 'software/releases', disk: $disk);
        try {
            $name = Str::limit(str_replace(['/', '\\', '%', "\r", "\n"], '-', $file->getClientOriginalName()), 200, '');

            return $this->software->addRelease($id, $data + ['object_key' => $key, 'file_name' => $name]);
        } catch (\Throwable $error) {
            $this->assets->remove($key, disk: $disk);
            if ($error instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['version' => 'Phiên bản đã tồn tại cho hệ điều hành này.']);
            }
            throw $error;
        }
    }

    public function cover(int $id, UploadedFile $file): SoftwareProduct
    {
        $key = $this->assets->store($file, 'software/covers');
        try {
            [$product, $oldKey] = DB::transaction(function () use ($id, $key): array {
                $current = $this->software->lockProduct($id);

                return [$this->software->saveProduct($id, ['cover_object_key' => $key]), $current->cover_object_key];
            }, 3);
        } catch (\Throwable $error) {
            $this->assets->remove($key);
            throw $error;
        }
        if ($oldKey) {
            try {
                $this->assets->remove($oldKey);
            } catch (\Throwable $error) {
                report($error);
            }
        }

        return $product;
    }

    public function publish(int $id, bool $published): SoftwareRelease
    {
        return $this->software->publish($id, $published);
    }

    public function downloads(int $userId): LengthAwarePaginator
    {
        return $this->software->downloadableReleases($userId);
    }

    public function download(int $userId, int $id): string
    {
        $release = $this->software->release($id);
        $license = $release->is_public_free ? null : $this->software->activeLicense($release->software_product_id, $userId);
        abort_unless($release->is_public_free || $license, 403, 'Bạn cần bản quyền đang hoạt động.');

        $url = $this->hasLocalInstaller($release)
            ? URL::temporarySignedRoute('software.download.local', now()->addMinutes(5), ['id' => $release->id])
            : $this->assets->temporaryUrl($release->object_key, $release->file_name);
        $this->software->recordDownload($userId, $release, $license);

        return $url;
    }

    public function localInstaller(int $id): array
    {
        $release = $this->software->release($id);
        abort_unless($this->hasLocalInstaller($release), 404);

        return [
            'path' => Storage::disk('local')->path($release->object_key),
            'name' => $release->file_name ?? basename($release->object_key),
        ];
    }

    private function hasLocalInstaller(SoftwareRelease $release): bool
    {
        return Storage::disk('local')->fileExists($release->object_key);
    }
}
