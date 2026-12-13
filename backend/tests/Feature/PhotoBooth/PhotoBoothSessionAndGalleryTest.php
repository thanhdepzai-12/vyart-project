<?php

namespace Tests\Feature\PhotoBooth;

use App\Enums\UserRole;
use App\Models\PhotoBoothFrame;
use App\Models\PhotoBoothFrameCategory;
use App\Models\User;
use App\Services\PhotoBooth\PhotoBoothStorageService;
use Database\Seeders\PhotoBoothSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PhotoBoothSessionAndGalleryTest extends TestCase
{
    use RefreshDatabase;

    private PhotoBoothFrame $activeFrame;

    public function test_new_web_results_can_use_private_desktop_r2_while_legacy_photos_keep_their_disk(): void
    {
        Storage::fake('local');
        Storage::fake('r2_desktop_photos');
        config([
            'photobooth.disks.private' => 'local',
            'photobooth.disks.new_results_on_desktop_r2' => true,
        ]);
        $service = app(PhotoBoothStorageService::class);
        $original = $this->makeResultPng('result.png');
        $oldKey = 'photobooth/results/legacy.png';
        Storage::disk('local')->put($oldKey, file_get_contents($original->getRealPath()));

        $saved = $service->storeResultPhoto($original, []);
        $this->assertStringStartsWith('photobooth/website-results/', $saved['object_key']);
        Storage::disk('r2_desktop_photos')->assertExists($saved['object_key']);
        Storage::disk('r2_desktop_photos')->assertExists($service->resultThumbnailKey($saved['object_key']));
        $this->assertSame('image/png', getimagesizefromstring($service->exportPrivatePhoto($oldKey, 'png'))['mime']);
        $this->assertSame('image/jpeg', getimagesizefromstring($service->exportPrivatePhoto($saved['object_key'], 'jpeg'))['mime']);
        $service->deletePrivate($saved['object_key']);
        Storage::disk('r2_desktop_photos')->assertMissing($saved['object_key']);
        Storage::disk('local')->assertExists($oldKey);
    }

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('r2_public');
        Storage::fake('r2_private');
        $this->seed(PhotoBoothSeeder::class);

        $category = PhotoBoothFrameCategory::query()->firstOrFail();
        $this->activeFrame = PhotoBoothFrame::query()->create([
            'category_id' => $category->id,
            'name' => 'Classic 4-Cut',
            'slug' => 'classic-4-cut',
            'frame_object_key' => 'photobooth/frames/seed-frame.png',
            'canvas_width' => 600,
            'canvas_height' => 1800,
            'photo_count' => 4,
            'layout_config' => [
                'canvas' => ['width' => 600, 'height' => 1800],
                'photoCount' => 4,
                'slots' => [
                    ['id' => 1, 'captureIndex' => 0, 'x' => 50, 'y' => 50, 'width' => 500, 'height' => 350, 'rotation' => 0, 'fit' => 'cover'],
                    ['id' => 2, 'captureIndex' => 1, 'x' => 50, 'y' => 450, 'width' => 500, 'height' => 350, 'rotation' => 0, 'fit' => 'cover'],
                    ['id' => 3, 'captureIndex' => 2, 'x' => 50, 'y' => 850, 'width' => 500, 'height' => 350, 'rotation' => 0, 'fit' => 'cover'],
                    ['id' => 4, 'captureIndex' => 3, 'x' => 50, 'y' => 1250, 'width' => 500, 'height' => 350, 'rotation' => 0, 'fit' => 'cover'],
                ],
            ],
            'is_featured' => true,
            'is_active' => true,
            'sort_order' => 1,
        ]);
    }

    public function test_guest_session_lifecycle_and_verified_claim_on_login_and_strict_privacy(): void
    {
        // 1. Guest starts session without login
        $startRes = $this->postJson('/api/v1/photobooth/sessions', [
            'frame_id' => $this->activeFrame->id,
        ])->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'started')
            ->assertJsonPath('data.frame_config_snapshot.name', 'Classic 4-Cut');

        $sessionId = $startRes->json('data.id');
        $sessionToken = $startRes->json('data.session_token');
        $this->assertNotEmpty($sessionToken);

        // 2. Guest cannot complete session with wrong token
        $this->patchJson("/api/v1/photobooth/sessions/{$sessionId}/complete", [
            'session_token' => 'wrong-token',
        ])->assertForbidden();

        // 3. Guest completes session with valid token (so local downloads are tracked)
        $this->patchJson("/api/v1/photobooth/sessions/{$sessionId}/complete", [
            'session_token' => $sessionToken,
        ])->assertOk()->assertJsonPath('data.status', 'completed');

        // 4. Unauthenticated user cannot upload to private bucket
        $this->post("/api/v1/photobooth/sessions/{$sessionId}/photos", [
            'photo' => $this->makeResultPng('result.png'),
            'session_token' => $sessionToken,
        ], ['Accept' => 'application/json'])->assertUnauthorized();

        // 5. Logged-in customer CANNOT claim guest session by ID alone (missing/wrong token)
        $owner = $this->createUser(UserRole::Customer);
        $otherCustomer = $this->createUser(UserRole::Customer);
        $admin = $this->createUser(UserRole::Admin);

        Sanctum::actingAs($owner);
        $this->post("/api/v1/photobooth/sessions/{$sessionId}/photos", [
            'photo' => $this->makeResultPng('result.png'),
        ], ['Accept' => 'application/json'])->assertForbidden();

        // 6. Owner claims guest session with valid token and saves result to private R2
        $saveRes = $this->post("/api/v1/photobooth/sessions/{$sessionId}/photos", [
            'photo' => $this->makeResultPng('result.png'),
            'session_token' => $sessionToken,
        ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.frame_name', 'Classic 4-Cut')
            ->assertJsonPath('data.width', 600)
            ->assertJsonPath('data.height', 1800);

        $photoId = $saveRes->json('data.id');
        $storedFiles = Storage::disk('r2_private')->files('photobooth/results');
        $this->assertCount(1, $storedFiles);
        $this->assertStringEndsWith('.webp', $storedFiles[0]);
        $master = Storage::disk('r2_private')->get($storedFiles[0]);
        $this->assertSame('VP8L', substr($master, 12, 4));
        $this->assertSame('image/webp', getimagesizefromstring($master)['mime']);
        $thumbnailKey = dirname($storedFiles[0]).'/thumbnails/'.basename($storedFiles[0]);
        $thumbnail = getimagesizefromstring(Storage::disk('r2_private')->get($thumbnailKey));
        $this->assertSame([150, 450, 'image/webp'], [$thumbnail[0], $thumbnail[1], $thumbnail['mime']]);

        // 7. Owner can list, view, and get temporary download URL
        $this->getJson('/api/v1/profile/photos')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson("/api/v1/profile/photos/{$photoId}")
            ->assertOk()
            ->assertJsonPath('data.id', $photoId);

        $this->getJson("/api/v1/profile/photos/{$photoId}/download")
            ->assertOk()
            ->assertJsonStructure(['success', 'data' => ['download_url', 'expires_in_minutes']]);
        foreach (['png', 'jpeg'] as $format) {
            $url = $this->getJson("/api/v1/profile/photos/{$photoId}/download?format={$format}")
                ->assertOk()->json('data.download_url');
            $download = $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/'.$format);
            $image = getimagesizefromstring($download->getContent());
            $this->assertSame([600, 1800, 'image/'.$format], [$image[0], $image[1], $image['mime']]);
        }

        // 8. Another customer CANNOT view, download, or delete owner's private photo
        Sanctum::actingAs($otherCustomer);
        $this->getJson("/api/v1/profile/photos/{$photoId}")->assertForbidden();
        $this->getJson("/api/v1/profile/photos/{$photoId}/download")->assertForbidden();
        $this->deleteJson("/api/v1/profile/photos/{$photoId}")->assertForbidden();

        // 9. Even Admin CANNOT view or download a customer's private photo by default,
        //    while still being able to view aggregate Photo Booth statistics!
        Sanctum::actingAs($admin);
        $this->getJson("/api/v1/profile/photos/{$photoId}")->assertForbidden();
        $this->getJson("/api/v1/profile/photos/{$photoId}/download")->assertForbidden();

        $statsRes = $this->getJson('/api/v1/admin/photobooth/statistics?period=month')
            ->assertOk()
            ->assertJsonPath('data.total_sessions', 1)
            ->assertJsonPath('data.completed_sessions', 1)
            ->assertJsonPath('data.active_frames', 1)
            ->assertJsonPath('data.saved_photos', 1);
        $this->assertGreaterThan(0, $statsRes->json('data.storage_bytes'));

        // 10. Owner deletes photo -> soft-deleted in DB and removed from private R2
        Sanctum::actingAs($owner);
        $this->deleteJson("/api/v1/profile/photos/{$photoId}")->assertNoContent();
        Storage::disk('r2_private')->assertMissing($storedFiles[0]);
        Storage::disk('r2_private')->assertMissing($thumbnailKey);
    }

    public function test_inactive_frame_cannot_start_new_session(): void
    {
        $this->activeFrame->update(['is_active' => false]);

        $this->postJson('/api/v1/photobooth/sessions', [
            'frame_id' => $this->activeFrame->id,
        ])->assertUnprocessable();
    }

    private function createUser(UserRole $role): User
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        return $user->refresh();
    }

    private function makeResultPng(string $filename): UploadedFile
    {
        $img = imagecreatetruecolor(600, 1800);
        $bg = imagecolorallocate($img, 11, 20, 16);
        imagefill($img, 0, 0, $bg);
        $tmpPath = tempnam(sys_get_temp_dir(), 'pbr_');
        imagepng($img, $tmpPath);
        imagedestroy($img);

        return new UploadedFile($tmpPath, $filename, 'image/png', null, true);
    }
}
