<?php

namespace App\Services\PhotoBooth;

use App\Models\PhotoBoothPhoto;
use App\Models\PhotoBoothSession;
use App\Models\User;
use App\Repositories\PhotoBooth\FrameRepository;
use App\Repositories\PhotoBooth\PhotoRepository;
use App\Repositories\PhotoBooth\PhotoSessionRepository;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

class PhotoSessionService
{
    public function __construct(
        private readonly FrameRepository $frames,
        private readonly PhotoSessionRepository $sessions,
        private readonly PhotoRepository $photos,
        private readonly PhotoBoothStorageService $storage,
        private readonly PhotoBoothSettingService $settings,
    ) {}

    /**
     * Start a new Photo Booth session for either a guest or an authenticated customer.
     * Snapshots frame configuration and object key at start time.
     *
     * @return array{session: PhotoBoothSession, session_token: string}
     */
    public function startSession(?User $user, int $frameId): array
    {
        $limits = $this->settings->getLimits();
        if (! $user && ! ($limits['allow_guest_sessions'] ?? true)) {
            throw new AccessDeniedHttpException('Vui lòng đăng nhập để sử dụng Photo Booth.');
        }

        $frame = $this->frames->findActiveById($frameId);
        if (! $frame) {
            throw ValidationException::withMessages([
                'frame_id' => ['Khung ảnh không tồn tại hoặc hiện đã bị vô hiệu hóa.'],
            ]);
        }

        $plainToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $plainToken);

        $snapshot = [
            'frame_id' => $frame->id,
            'name' => $frame->name,
            'slug' => $frame->slug,
            'frame_object_key' => $frame->frame_object_key,
            'frame_url' => $this->storage->publicUrl($frame->frame_object_key),
            'canvas_width' => $frame->canvas_width,
            'canvas_height' => $frame->canvas_height,
            'photo_count' => $frame->photo_count,
            'layout_config' => $frame->layout_config,
        ];

        $session = $this->sessions->create([
            'user_id' => $user?->id,
            'frame_id' => $frame->id,
            'frame_config_snapshot' => $snapshot,
            'session_token_hash' => $tokenHash,
            'status' => PhotoBoothSession::STATUS_STARTED,
            'created_at' => Carbon::now(),
        ]);

        return [
            'session' => $session,
            'session_token' => $plainToken,
        ];
    }

    /**
     * Mark a session as completed (e.g., when Studio finishes composing/downloading on device).
     */
    public function completeSession(int $sessionId, ?User $user, ?string $sessionToken): PhotoBoothSession
    {
        $session = $this->sessions->findById($sessionId);
        if (! $session) {
            throw new NotFoundHttpException('Không tìm thấy phiên chụp.');
        }

        $this->assertSessionAccess($session, $user, $sessionToken, allowAnonymousOwnerClaim: false);

        if ($session->status === PhotoBoothSession::STATUS_STARTED) {
            $session->status = PhotoBoothSession::STATUS_COMPLETED;
            $session->completed_at = Carbon::now();
            $session = $this->sessions->save($session);
        }

        return $session;
    }

    /**
     * Save final composed image to private Cloudflare R2 bucket for an authenticated customer.
     * For anonymous sessions created before login, requires matching cryptographic session_token.
     */
    public function saveResult(User $user, int $sessionId, UploadedFile $photoFile, ?string $sessionToken = null): PhotoBoothPhoto
    {
        $limits = $this->settings->getLimits();

        // Pre-verify session ownership before uploading file to R2
        $existingSession = $this->sessions->findById($sessionId);
        if (! $existingSession) {
            throw new NotFoundHttpException('Không tìm thấy phiên chụp.');
        }

        $this->assertSessionAccess($existingSession, $user, $sessionToken, allowAnonymousOwnerClaim: true);

        $stored = $this->storage->storeResultPhoto($photoFile, $limits);

        try {
            return DB::transaction(function () use ($user, $sessionId, $sessionToken, $stored): PhotoBoothPhoto {
                $lockedSession = $this->sessions->findByIdForUpdate($sessionId);
                if (! $lockedSession) {
                    throw new NotFoundHttpException('Không tìm thấy phiên chụp.');
                }

                $this->assertSessionAccess($lockedSession, $user, $sessionToken, allowAnonymousOwnerClaim: true);

                // Claim anonymous session securely upon verified token
                if ($lockedSession->user_id === null) {
                    $lockedSession->user_id = $user->id;
                }
                $lockedSession->status = PhotoBoothSession::STATUS_SAVED;
                if ($lockedSession->completed_at === null) {
                    $lockedSession->completed_at = Carbon::now();
                }
                $this->sessions->save($lockedSession);

                return $this->photos->create([
                    'session_id' => $lockedSession->id,
                    'user_id' => $user->id,
                    'object_key' => $stored['object_key'],
                    'mime_type' => $stored['mime_type'],
                    'file_size' => $stored['file_size'],
                    'width' => $stored['width'],
                    'height' => $stored['height'],
                    'created_at' => Carbon::now(),
                ]);
            });
        } catch (Throwable $exception) {
            $this->storage->deletePrivate($stored['object_key']);
            throw $exception;
        }
    }

    /**
     * Enforce strict session ownership verification.
     * An arbitrary session ID alone is NEVER sufficient to claim or modify a session.
     */
    private function assertSessionAccess(
        PhotoBoothSession $session,
        ?User $user,
        ?string $sessionToken,
        bool $allowAnonymousOwnerClaim,
    ): void {
        if ($session->user_id !== null) {
            if ($user && (int) $session->user_id === (int) $user->id) {
                return;
            }
            throw new AccessDeniedHttpException('Bạn không có quyền truy cập phiên chụp này.');
        }

        // Anonymous session MUST provide the exact cryptographic session_token issued at start
        if (! is_string($sessionToken) || $sessionToken === '') {
            throw new AccessDeniedHttpException('Thiếu mã xác thực phiên chụp hợp lệ.');
        }

        $providedHash = hash('sha256', $sessionToken);
        if (! hash_equals((string) $session->session_token_hash, $providedHash)) {
            throw new AccessDeniedHttpException('Mã xác thực phiên chụp không hợp lệ.');
        }

        if ($allowAnonymousOwnerClaim && ! $user) {
            throw new AccessDeniedHttpException('Vui lòng đăng nhập để lưu ảnh vào tài khoản.');
        }
    }
}
