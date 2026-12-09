<?php

namespace Tests\Feature\PhotoBooth;

use App\Enums\UserRole;
use App\Models\PhotoBoothFrameCategory;
use App\Models\User;
use App\Repositories\AdminDashboard\StaffPermissionRepository;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PhotoBoothSeeder;
use Database\Seeders\PhotoBoothThemeFrameSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PhotoBoothAdminFrameTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('r2_public');
        Storage::fake('r2_private');
        $this->seed(PhotoBoothSeeder::class);
    }

    public function test_seeder_populates_nine_dynamic_categories_idempotently(): void
    {
        $this->seed(PhotoBoothSeeder::class);

        $this->assertSame(9, PhotoBoothFrameCategory::query()->count());
        $this->assertDatabaseHas('photobooth_frame_categories', ['slug' => 'korean-style']);
        $this->assertDatabaseHas('photobooth_frame_categories', ['slug' => 'tet']);
    }

    public function test_themed_frames_are_idempotent_and_filter_by_category_and_layout(): void
    {
        $this->seed(PhotoBoothThemeFrameSeeder::class);
        $this->seed(PhotoBoothThemeFrameSeeder::class);

        $this->assertDatabaseCount('photobooth_frames', 18);
        foreach (['christmas', 'tet', 'cartoon'] as $category) {
            foreach (['4-cut' => [1200, 3600, 4], 'grid-2x2' => [1600, 2200, 4], '2-cut' => [1200, 1900, 2]] as $layout => [$width, $height, $photoCount]) {
                $response = $this->getJson("/api/v1/photobooth/frames?category={$category}&layout={$layout}")
                    ->assertOk()->assertJsonCount(2, 'data');

                foreach ($response->json('data') as $frame) {
                    $this->assertSame($category, $frame['category']['slug']);
                    $this->assertSame([$width, $height, $photoCount], [$frame['canvas_width'], $frame['canvas_height'], $frame['photo_count']]);
                    Storage::disk('r2_public')->assertExists($frame['frame_object_key']);
                    Storage::disk('r2_public')->assertExists($frame['thumbnail_object_key']);
                }
            }
        }

        $this->getJson('/api/v1/photobooth/frames?layout=unknown')->assertUnprocessable();
    }

    public function test_admin_can_upload_transparent_png_frame_and_publish_to_storefront(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $category = PhotoBoothFrameCategory::query()->where('slug', 'korean-style')->firstOrFail();

        Sanctum::actingAs($admin);

        $pngFile = $this->makePngUpload('classic-4cut.png', 600, 1800, transparent: true);
        $layout = $this->sampleLayout(600, 1800);

        $createRes = $this->post('/api/v1/admin/photobooth/frames', [
            'category_id' => $category->id,
            'name' => 'MYFCam Gold 4-Cut',
            'description' => 'Khung 4 ảnh phong cách Hàn Quốc',
            'frame_file' => $pngFile,
            'layout_config' => json_encode($layout),
            'is_featured' => true,
            'is_active' => true,
            'sort_order' => 1,
        ], ['Accept' => 'application/json']);

        $createRes->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'MYFCam Gold 4-Cut')
            ->assertJsonPath('data.canvas_width', 600)
            ->assertJsonPath('data.canvas_height', 1800)
            ->assertJsonPath('data.photo_count', 4)
            ->assertJsonMissingPath('data.transparency_warning');

        $objectKey = $createRes->json('data.frame_object_key');
        Storage::disk('r2_public')->assertExists($objectKey);

        // Public storefront receives the newly created active frame
        $publicList = $this->getJson('/api/v1/photobooth/frames');
        $publicList->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'MYFCam Gold 4-Cut');

        // Disable frame -> immediately hidden from storefront
        $frameId = $createRes->json('data.id');
        $this->patchJson("/api/v1/admin/photobooth/frames/{$frameId}/status", [
            'is_active' => false,
        ])->assertOk()->assertJsonPath('data.is_active', false);

        $this->getJson('/api/v1/photobooth/frames')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $slug = $createRes->json('data.slug');
        $this->getJson("/api/v1/photobooth/frames/{$slug}")->assertNotFound();
    }

    public function test_opaque_png_triggers_transparency_warning_and_fake_png_is_rejected(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $category = PhotoBoothFrameCategory::query()->firstOrFail();
        Sanctum::actingAs($admin);

        // Opaque PNG without alpha cutout triggers warning
        $opaquePng = $this->makePngUpload('opaque.png', 600, 900, transparent: false);
        $res = $this->post('/api/v1/admin/photobooth/frames', [
            'category_id' => $category->id,
            'name' => 'Opaque Warning Frame',
            'frame_file' => $opaquePng,
            'layout_config' => json_encode($this->sampleLayout(600, 900, 2)),
        ], ['Accept' => 'application/json']);

        $res->assertCreated()
            ->assertJsonPath('data.transparency_warning', true);

        // Fake PNG (plain text renamed .png) is rejected with 422
        $fakePng = UploadedFile::fake()->createWithContent('malicious.png', 'not-a-png-file');
        $this->post('/api/v1/admin/photobooth/frames', [
            'category_id' => $category->id,
            'name' => 'Invalid Frame',
            'frame_file' => $fakePng,
            'layout_config' => json_encode($this->sampleLayout(600, 900, 2)),
        ], ['Accept' => 'application/json'])->assertUnprocessable();
    }

    public function test_admin_can_duplicate_and_manage_categories_and_keep_referenced_frame_files(): void
    {
        $admin = $this->createUser(UserRole::Admin);
        $category = PhotoBoothFrameCategory::query()->firstOrFail();
        Sanctum::actingAs($admin);

        $created = $this->post('/api/v1/admin/photobooth/frames', [
            'category_id' => $category->id,
            'name' => 'Original Frame',
            'frame_file' => $this->makePngUpload('orig.png', 600, 1200, transparent: true),
            'layout_config' => json_encode($this->sampleLayout(600, 1200, 2)),
            'is_active' => true,
        ], ['Accept' => 'application/json'])->assertCreated();

        $frameId = $created->json('data.id');
        $originalKey = $created->json('data.frame_object_key');

        // Start a session referencing original frame object key
        $this->postJson('/api/v1/photobooth/sessions', ['frame_id' => $frameId])->assertCreated();

        // Update frame with a new PNG -> old PNG MUST remain because session snapshot references it
        $updated = $this->post("/api/v1/admin/photobooth/frames/{$frameId}", [
            '_method' => 'PUT',
            'name' => 'Original Frame v2',
            'frame_file' => $this->makePngUpload('v2.png', 600, 1200, transparent: true),
            'layout_config' => json_encode($this->sampleLayout(600, 1200, 2)),
        ], ['Accept' => 'application/json'])->assertOk();

        $newKey = $updated->json('data.frame_object_key');
        $this->assertNotSame($originalKey, $newKey);
        Storage::disk('r2_public')->assertExists($originalKey);
        Storage::disk('r2_public')->assertExists($newKey);

        // Duplicate frame
        $dup = $this->postJson("/api/v1/admin/photobooth/frames/{$frameId}/duplicate")
            ->assertCreated()
            ->assertJsonPath('data.is_active', false);
        $this->assertStringContainsString('(Bản sao)', $dup->json('data.name'));

        // Category CRUD
        $catCreate = $this->postJson('/api/v1/admin/photobooth/categories', [
            'name' => 'Wedding Deluxe',
            'description' => 'Khung cưới cao cấp',
        ])->assertCreated();
        $newCatId = $catCreate->json('data.id');

        $this->putJson("/api/v1/admin/photobooth/categories/{$newCatId}", [
            'name' => 'Wedding Luxury',
        ])->assertOk()->assertJsonPath('data.name', 'Wedding Luxury');

        $this->deleteJson("/api/v1/admin/photobooth/categories/{$newCatId}")->assertNoContent();
    }

    public function test_role_authorization_blocks_customers_and_restricts_staff_from_delete_and_settings(): void
    {
        $customer = $this->createUser(UserRole::Customer);
        $staff = $this->createUser(UserRole::Staff);
        $admin = $this->createUser(UserRole::Admin);
        $category = PhotoBoothFrameCategory::query()->firstOrFail();

        Sanctum::actingAs($admin);
        $created = $this->post('/api/v1/admin/photobooth/frames', [
            'category_id' => $category->id,
            'name' => 'Auth Test Frame',
            'frame_file' => $this->makePngUpload('auth.png', 600, 1200, transparent: true),
            'layout_config' => json_encode($this->sampleLayout(600, 1200, 2)),
        ], ['Accept' => 'application/json'])->assertCreated();
        $frameId = $created->json('data.id');

        // Customer blocked from admin endpoints
        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/admin/photobooth/frames')->assertForbidden();
        $this->getJson('/api/v1/admin/photobooth/statistics')->assertForbidden();
        $this->putJson('/api/v1/admin/photobooth/settings', ['max_frame_size_mb' => 20])->assertForbidden();

        // Staff requires an explicit Photo Booth permission.
        $this->seed(PermissionSeeder::class);
        Sanctum::actingAs($staff);
        $this->getJson('/api/v1/admin/photobooth/frames')->assertForbidden();
        app(StaffPermissionRepository::class)
            ->syncUserPermissions($staff, ['photobooth.manage'], $admin->id);
        $this->getJson('/api/v1/admin/photobooth/frames')->assertOk();
        $this->getJson('/api/v1/admin/photobooth/statistics')->assertOk();
        $this->deleteJson("/api/v1/admin/photobooth/frames/{$frameId}")->assertForbidden();
        $this->putJson('/api/v1/admin/photobooth/settings', ['max_frame_size_mb' => 20])->assertForbidden();

        // Admin can update settings and soft-delete frame
        Sanctum::actingAs($admin);
        $this->putJson('/api/v1/admin/photobooth/settings', [
            'max_frame_size_mb' => 12,
            'presigned_url_ttl_minutes' => 10,
        ])->assertOk()->assertJsonPath('data.max_frame_size_mb', 12);

        $this->deleteJson("/api/v1/admin/photobooth/frames/{$frameId}")->assertNoContent();
    }

    private function createUser(UserRole $role): User
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        return $user->refresh();
    }

    private function makePngUpload(string $filename, int $width, int $height, bool $transparent): UploadedFile
    {
        $img = imagecreatetruecolor($width, $height);
        imagesavealpha($img, true);
        imagealphablending($img, false);

        if ($transparent) {
            $clear = imagecolorallocatealpha($img, 0, 0, 0, 127);
            imagefill($img, 0, 0, $clear);
            $gold = imagecolorallocatealpha($img, 212, 175, 55, 0);
            imagerectangle($img, 0, 0, $width - 1, $height - 1, $gold);
        } else {
            $solid = imagecolorallocate($img, 11, 20, 16);
            imagefill($img, 0, 0, $solid);
        }

        $tmpPath = tempnam(sys_get_temp_dir(), 'pb_');
        imagepng($img, $tmpPath);
        imagedestroy($img);

        return new UploadedFile($tmpPath, $filename, 'image/png', null, true);
    }

    private function sampleLayout(int $width, int $height, int $count = 4): array
    {
        $slots = [];
        $slotH = (int) floor(($height - 100) / $count) - 20;
        for ($i = 0; $i < $count; $i++) {
            $slots[] = [
                'id' => $i + 1,
                'captureIndex' => $i,
                'x' => 50,
                'y' => 40 + $i * ($slotH + 20),
                'width' => $width - 100,
                'height' => max(40, $slotH),
                'rotation' => 0,
                'fit' => 'cover',
            ];
        }

        return [
            'canvas' => ['width' => $width, 'height' => $height],
            'photoCount' => $count,
            'slots' => $slots,
        ];
    }
}
