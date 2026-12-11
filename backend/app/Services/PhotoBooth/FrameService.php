<?php

namespace App\Services\PhotoBooth;

use App\Models\PhotoBoothFrame;
use App\Models\User;
use App\Repositories\PhotoBooth\FrameRepository;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

class FrameService
{
    public function __construct(
        private readonly FrameRepository $frames,
        private readonly PhotoBoothStorageService $storage,
        private readonly PhotoBoothSettingService $settings,
    ) {}

    public function listPublic(array $filters, int $perPage = 24): LengthAwarePaginator
    {
        return $this->frames->paginateActive($filters, max(1, min(50, $perPage)));
    }

    public function getPublicBySlug(string $slug): PhotoBoothFrame
    {
        $frame = $this->frames->findActiveBySlug($slug);
        if (! $frame) {
            throw new NotFoundHttpException('Khung ảnh không tồn tại hoặc đã bị vô hiệu hóa.');
        }

        return $frame;
    }

    public function listAdmin(User $actor, array $filters, int $perPage = 15): LengthAwarePaginator
    {
        Gate::forUser($actor)->authorize('viewAny', PhotoBoothFrame::class);

        return $this->frames->paginateAdmin($filters, max(1, min(50, $perPage)));
    }

    public function getAdminById(User $actor, int $id): PhotoBoothFrame
    {
        $frame = $this->frames->findById($id);
        if (! $frame) {
            throw new NotFoundHttpException('Không tìm thấy khung ảnh.');
        }
        Gate::forUser($actor)->authorize('view', $frame);

        return $frame;
    }

    /**
     * @return array{frame: PhotoBoothFrame, transparency_warning: bool}
     */
    public function create(User $actor, array $validated, UploadedFile $frameFile, ?UploadedFile $thumbnailFile = null): array
    {
        Gate::forUser($actor)->authorize('create', PhotoBoothFrame::class);

        return $this->store($validated, $frameFile, $thumbnailFile, $actor->id);
    }

    public function installBundledFrame(array $preset, UploadedFile $frameFile, UploadedFile $thumbnailFile): PhotoBoothFrame
    {
        return $this->store($preset, $frameFile, $thumbnailFile, null)['frame'];
    }

    /**
     * @return array{frame: PhotoBoothFrame, transparency_warning: bool}
     */
    private function store(array $validated, UploadedFile $frameFile, ?UploadedFile $thumbnailFile, ?int $createdBy): array
    {
        $limits = $this->settings->getLimits();
        $uploadedFrame = $this->storage->storeFramePng($frameFile, $limits);
        $uploadedThumbKey = null;

        try {
            if ($thumbnailFile) {
                $uploadedThumbKey = $this->storage->storeThumbnail($thumbnailFile);
            }

            $normalizedLayout = $this->validateAndNormalizeLayout(
                $validated['layout_config'],
                $uploadedFrame['width'],
                $uploadedFrame['height'],
                $limits,
            );

            $frame = DB::transaction(function () use ($createdBy, $validated, $uploadedFrame, $uploadedThumbKey, $normalizedLayout): PhotoBoothFrame {
                return $this->frames->create([
                    'category_id' => (int) $validated['category_id'],
                    'name' => trim($validated['name']),
                    'slug' => $createdBy === null ? $validated['slug'] : $this->uniqueSlug($validated['slug'] ?? $validated['name']),
                    'description' => $validated['description'] ?? null,
                    'frame_object_key' => $uploadedFrame['object_key'],
                    'thumbnail_object_key' => $uploadedThumbKey,
                    'canvas_width' => $normalizedLayout['canvas']['width'],
                    'canvas_height' => $normalizedLayout['canvas']['height'],
                    'photo_count' => $normalizedLayout['photoCount'],
                    'layout_config' => $normalizedLayout,
                    'is_featured' => (bool) ($validated['is_featured'] ?? false),
                    'is_active' => (bool) ($validated['is_active'] ?? true),
                    'sort_order' => (int) ($validated['sort_order'] ?? 0),
                    'created_by' => $createdBy,
                ]);
            });

            return [
                'frame' => $frame,
                'transparency_warning' => ! $uploadedFrame['has_transparency'],
            ];
        } catch (Throwable $exception) {
            // Clean up newly uploaded R2 objects if DB write or layout validation failed
            $this->storage->deletePublic($uploadedFrame['object_key']);
            $this->storage->deletePublic($uploadedThumbKey);

            throw $exception;
        }
    }

    /**
     * @return array{frame: PhotoBoothFrame, transparency_warning: bool}
     */
    public function update(User $actor, int $id, array $validated, ?UploadedFile $frameFile = null, ?UploadedFile $thumbnailFile = null): array
    {
        $frame = $this->frames->findById($id);
        if (! $frame) {
            throw new NotFoundHttpException('Không tìm thấy khung ảnh.');
        }
        Gate::forUser($actor)->authorize('update', $frame);

        $limits = $this->settings->getLimits();
        $newFrameUpload = null;
        $newThumbKey = null;
        $oldFrameKey = $frame->frame_object_key;
        $oldThumbKey = $frame->thumbnail_object_key;

        try {
            if ($frameFile) {
                $newFrameUpload = $this->storage->storeFramePng($frameFile, $limits);
            }
            if ($thumbnailFile) {
                $newThumbKey = $this->storage->storeThumbnail($thumbnailFile);
            }

            $canvasWidth = $newFrameUpload['width'] ?? $frame->canvas_width;
            $canvasHeight = $newFrameUpload['height'] ?? $frame->canvas_height;

            $rawLayout = $validated['layout_config'] ?? $frame->layout_config;
            $normalizedLayout = $this->validateAndNormalizeLayout($rawLayout, $canvasWidth, $canvasHeight, $limits);

            $attributes = [
                'canvas_width' => $normalizedLayout['canvas']['width'],
                'canvas_height' => $normalizedLayout['canvas']['height'],
                'photo_count' => $normalizedLayout['photoCount'],
                'layout_config' => $normalizedLayout,
            ];

            if (array_key_exists('category_id', $validated)) {
                $attributes['category_id'] = (int) $validated['category_id'];
            }
            if (array_key_exists('name', $validated)) {
                $attributes['name'] = trim($validated['name']);
            }
            if (array_key_exists('slug', $validated) && $validated['slug'] !== null && $validated['slug'] !== '') {
                $attributes['slug'] = $this->uniqueSlug($validated['slug'], $frame->id);
            }
            if (array_key_exists('description', $validated)) {
                $attributes['description'] = $validated['description'];
            }
            if (array_key_exists('is_featured', $validated)) {
                $attributes['is_featured'] = (bool) $validated['is_featured'];
            }
            if (array_key_exists('is_active', $validated)) {
                $attributes['is_active'] = (bool) $validated['is_active'];
            }
            if (array_key_exists('sort_order', $validated)) {
                $attributes['sort_order'] = (int) $validated['sort_order'];
            }
            if ($newFrameUpload) {
                $attributes['frame_object_key'] = $newFrameUpload['object_key'];
                if (! $newThumbKey && $oldThumbKey) {
                    $attributes['thumbnail_object_key'] = null;
                }
            }
            if ($newThumbKey) {
                $attributes['thumbnail_object_key'] = $newThumbKey;
            }

            $updated = DB::transaction(fn () => $this->frames->update($frame, $attributes));

            // Only clean up old object keys after commit AND when no other frame/session references them
            if ($newFrameUpload && $oldFrameKey && ! $this->frames->isObjectKeyReferenced($oldFrameKey)) {
                $this->storage->deletePublic($oldFrameKey);
            }
            if (($newThumbKey || $newFrameUpload) && $oldThumbKey && ! $this->frames->isObjectKeyReferenced($oldThumbKey)) {
                $this->storage->deletePublic($oldThumbKey);
            }

            return [
                'frame' => $updated,
                'transparency_warning' => $newFrameUpload ? ! $newFrameUpload['has_transparency'] : false,
            ];
        } catch (Throwable $exception) {
            if ($newFrameUpload) {
                $this->storage->deletePublic($newFrameUpload['object_key']);
            }
            if ($newThumbKey) {
                $this->storage->deletePublic($newThumbKey);
            }

            throw $exception;
        }
    }

    public function toggleStatus(User $actor, int $id, bool $isActive): PhotoBoothFrame
    {
        $frame = $this->frames->findById($id);
        if (! $frame) {
            throw new NotFoundHttpException('Không tìm thấy khung ảnh.');
        }
        Gate::forUser($actor)->authorize('update', $frame);

        return $this->frames->update($frame, ['is_active' => $isActive]);
    }

    public function duplicate(User $actor, int $id): PhotoBoothFrame
    {
        $source = $this->frames->findById($id);
        if (! $source) {
            throw new NotFoundHttpException('Không tìm thấy khung ảnh.');
        }
        Gate::forUser($actor)->authorize('create', PhotoBoothFrame::class);

        $copyName = $source->name.' (Bản sao)';

        return $this->frames->create([
            'category_id' => $source->category_id,
            'name' => $copyName,
            'slug' => $this->uniqueSlug($source->slug.'-copy'),
            'description' => $source->description,
            'frame_object_key' => $source->frame_object_key,
            'thumbnail_object_key' => $source->thumbnail_object_key,
            'canvas_width' => $source->canvas_width,
            'canvas_height' => $source->canvas_height,
            'photo_count' => $source->photo_count,
            'layout_config' => $source->layout_config,
            'is_featured' => false,
            'is_active' => false,
            'sort_order' => $source->sort_order + 1,
            'created_by' => $actor->id,
        ]);
    }

    public function delete(User $actor, int $id): void
    {
        $frame = $this->frames->findById($id);
        if (! $frame) {
            throw new NotFoundHttpException('Không tìm thấy khung ảnh.');
        }
        Gate::forUser($actor)->authorize('delete', $frame);

        // Soft-delete preserves historical session snapshots and references
        $this->frames->delete($frame);
    }

    /**
     * Strict server-side validation and synchronization of layout_config JSON.
     */
    public function validateAndNormalizeLayout(mixed $rawLayout, int $canvasWidth, int $canvasHeight, array $limits): array
    {
        if (is_string($rawLayout)) {
            $decoded = json_decode($rawLayout, true);
            if (! is_array($decoded)) {
                throw ValidationException::withMessages([
                    'layout_config' => ['Cấu hình layout_config không phải chuỗi JSON hợp lệ.'],
                ]);
            }
            $rawLayout = $decoded;
        }

        if (! is_array($rawLayout) || ! isset($rawLayout['slots']) || ! is_array($rawLayout['slots']) || count($rawLayout['slots']) === 0) {
            throw ValidationException::withMessages([
                'layout_config' => ['Khung ảnh phải có ít nhất 1 ô ảnh trong layout_config.slots.'],
            ]);
        }

        if (count($rawLayout['slots']) > 16) {
            throw ValidationException::withMessages([
                'layout_config' => ['Một khung ảnh hỗ trợ tối đa 16 ô ảnh.'],
            ]);
        }

        $maxW = (int) ($limits['max_canvas_width'] ?? 4000);
        $maxH = (int) ($limits['max_canvas_height'] ?? 6000);
        if ($canvasWidth < 200 || $canvasHeight < 200 || $canvasWidth > $maxW || $canvasHeight > $maxH) {
            throw ValidationException::withMessages([
                'layout_config' => ['Kích thước canvas vượt giới hạn hệ thống.'],
            ]);
        }

        $normalizedSlots = [];
        $captureIndices = [];

        foreach ($rawLayout['slots'] as $idx => $slot) {
            if (! is_array($slot)) {
                throw ValidationException::withMessages([
                    "layout_config.slots.{$idx}" => ['Cấu trúc ô ảnh không hợp lệ.'],
                ]);
            }

            $x = (int) round((float) ($slot['x'] ?? 0));
            $y = (int) round((float) ($slot['y'] ?? 0));
            $w = (int) round((float) ($slot['width'] ?? 0));
            $h = (int) round((float) ($slot['height'] ?? 0));
            $rotation = (float) ($slot['rotation'] ?? 0);
            $captureIndex = (int) ($slot['captureIndex'] ?? $idx);
            $fit = ($slot['fit'] ?? 'cover') === 'contain' ? 'contain' : 'cover';

            if ($w < 20 || $h < 20 || $w > $canvasWidth * 2 || $h > $canvasHeight * 2) {
                throw ValidationException::withMessages([
                    "layout_config.slots.{$idx}" => ['Chiều rộng và chiều cao ô ảnh không hợp lệ.'],
                ]);
            }

            if ($x < -$canvasWidth || $x > $canvasWidth || $y < -$canvasHeight || $y > $canvasHeight) {
                throw ValidationException::withMessages([
                    "layout_config.slots.{$idx}" => ['Tọa độ X, Y của ô ảnh nằm ngoài vùng hợp lệ của khung.'],
                ]);
            }

            if ($rotation < -360 || $rotation > 360) {
                throw ValidationException::withMessages([
                    "layout_config.slots.{$idx}" => ['Góc xoay phải nằm trong khoảng -360 đến 360 độ.'],
                ]);
            }

            if ($captureIndex < 0 || $captureIndex > 15) {
                throw ValidationException::withMessages([
                    "layout_config.slots.{$idx}" => ['captureIndex phải nằm trong khoảng 0..15.'],
                ]);
            }

            $captureIndices[] = $captureIndex;
            $normalizedSlots[] = [
                'id' => isset($slot['id']) && is_numeric($slot['id']) ? (int) $slot['id'] : ($idx + 1),
                'captureIndex' => $captureIndex,
                'x' => $x,
                'y' => $y,
                'width' => $w,
                'height' => $h,
                'rotation' => round($rotation, 2),
                'fit' => $fit,
            ];
        }

        $photoCount = max($captureIndices) + 1;

        return [
            'canvas' => [
                'width' => $canvasWidth,
                'height' => $canvasHeight,
            ],
            'photoCount' => $photoCount,
            'slots' => $normalizedSlots,
        ];
    }

    private function uniqueSlug(string $source, ?int $ignoreId = null): string
    {
        $base = Str::slug($source) ?: 'frame';
        $slug = $base;
        $suffix = 2;

        while ($this->frames->existsBySlug($slug, $ignoreId)) {
            $slug = $base.'-'.$suffix;
            $suffix++;
        }

        return $slug;
    }
}
