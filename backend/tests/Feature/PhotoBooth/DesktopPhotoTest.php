<?php

namespace Tests\Feature\PhotoBooth;

use App\Enums\UserRole;
use App\Models\DesktopPhoto;
use App\Models\SoftwareLicense;
use App\Models\SoftwarePlan;
use App\Models\SoftwareProduct;
use App\Models\SoftwarePurchase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Tests\TestCase;

class DesktopPhotoTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/desktop/photos';

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'filesystems.disks.r2_desktop_photos.bucket' => 'private-qa',
            'filesystems.disks.r2_desktop_photos.endpoint' => 'https://r2.example.test',
            'filesystems.disks.r2_desktop_photos.key' => 'test-id',
            'filesystems.disks.r2_desktop_photos.secret' => 'test-secret',
        ]);
        Storage::fake('r2_desktop_photos')->buildTemporaryUrlsUsing(fn ($key, $expires, $options) => 'https://r2.example.test/'.$key.'?expires='.$expires->timestamp.'&'.http_build_query($options));
    }

    public function test_paid_devices_store_retry_list_download_and_delete_only_in_their_own_folder(): void
    {
        $plan = $this->desktopPlan();
        [$owner, $key] = $this->license($plan);
        [$other, $otherKey] = $this->license($plan);
        $photo = UploadedFile::fake()->image('photo.png', 100, 100);
        $uploadId = (string) Str::uuid();
        $data = ['upload_id' => $uploadId, 'photo' => $photo, 'user_id' => $other->id, 'object_key' => 'forged'];
        $id = $this->post(self::URL, $data, $this->headers($key))->assertCreated()->json('data.id');
        $this->post(self::URL, $data, $this->headers($key))->assertOk()->assertJsonPath('data.id', $id);
        $this->post(self::URL, $data, $this->headers($otherKey))->assertCreated();
        $this->assertDatabaseCount('desktop_photos', 2);
        $saved = DesktopPhoto::query()->findOrFail($id);
        $this->assertSame($owner->id, $saved->user_id);
        $this->assertStringStartsWith("desktop/photos/{$owner->id}/", $saved->object_key);
        Storage::disk('r2_desktop_photos')->assertExists($saved->object_key);
        $this->assertStringEndsWith('.webp', $saved->object_key);
        $stored = Storage::disk('r2_desktop_photos')->get($saved->object_key);
        $this->assertSame('VP8L', substr($stored, 12, 4));
        $this->assertSame(strlen($stored), $saved->file_size);

        $this->getJson(self::URL.'?date='.$saved->photo_date, $this->headers($key))
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
        $this->getJson(self::URL.'?date=2000-01-01', $this->headers($key))->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::URL, $this->headers($otherKey))->assertOk()->assertJsonCount(1, 'data')->assertJsonMissing(['id' => $id]);
        $this->getJson(self::URL."/{$id}/download", $this->headers($otherKey))->assertNotFound();
        $this->deleteJson(self::URL."/{$id}", headers: $this->headers($otherKey))->assertNotFound();
        foreach (['png', 'jpeg'] as $format) {
            $url = $this->getJson(self::URL."/{$id}/download?format={$format}", $this->headers($key))->assertOk()->json('data.url');
            $download = $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/'.$format);
            $this->assertStringStartsWith('attachment;', $download->headers->get('Content-Disposition'));
            $image = getimagesizefromstring($download->getContent());
            $this->assertSame([100, 100, 'image/'.$format], [$image[0], $image[1], $image['mime']]);
        }
        $this->deleteJson(self::URL."/{$id}", headers: $this->headers($key))->assertNoContent();
        Storage::disk('r2_desktop_photos')->assertMissing($saved->object_key);
        $this->assertDatabaseCount('desktop_photos', 1);
    }

    public function test_unpaid_licenses_unactivated_devices_and_revoked_keys_are_denied(): void
    {
        $plan = $this->desktopPlan();
        [, $key, $license] = $this->license($plan);
        [, $unpaidKey] = $this->license($plan, false);
        $this->getJson(self::URL, $this->headers($unpaidKey))->assertForbidden();
        $this->getJson(self::URL, ['Authorization' => 'Bearer '.$key, 'X-MYFCam-Device' => 'other-device'])->assertForbidden();
        $this->getJson(self::URL.'?license_key='.$key.'&device=activated-device')->assertUnprocessable();
        $this->getJson(self::URL, $this->headers($key))->assertOk();
        $license->update(['revoked_at' => now()]);
        $this->getJson(self::URL, $this->headers($key))->assertForbidden();
    }

    public function test_gallery_accepts_paid_legacy_photobooth_licenses_only_for_eligible_products(): void
    {
        $legacyPlan = $this->desktopPlan('photobooth-pro');
        [, $paidKey] = $this->license($legacyPlan);
        [, $unpaidKey] = $this->license($legacyPlan, false);
        [, $otherProductKey] = $this->license($this->desktopPlan('other-software'));

        $this->getJson(self::URL, $this->headers($paidKey))->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::URL, $this->headers($unpaidKey))->assertForbidden();
        $this->getJson(self::URL, $this->headers($otherProductKey))->assertForbidden();
    }

    public function test_qr_opens_only_the_signed_photo_with_the_same_expiry_for_page_and_image(): void
    {
        [, $key] = $this->license($this->desktopPlan());
        $data = ['upload_id' => (string) Str::uuid(), 'photo' => UploadedFile::fake()->image('photo.png', 24, 24)];
        $saved = $this->post(self::URL, $data, $this->headers($key))->assertCreated()
            ->assertJsonPath('data.newly_saved', true)->json('data');
        $this->post(self::URL, $data, $this->headers($key))->assertOk()->assertJsonPath('data.newly_saved', false);
        $this->get('/desktop/share/'.$saved['id'])->assertForbidden();

        $page = $this->get($saved['share_url'])->assertOk()->assertSee('Ảnh của bạn')
            ->assertSee('Lưu ảnh')->assertHeader('Referrer-Policy', 'no-referrer');
        preg_match('/data-image-url="([^"]+)"/', $page->getContent(), $matches);
        $imageUrl = html_entity_decode($matches[1]);
        $image = $this->get($imageUrl)->assertOk()->assertHeader('Content-Type', 'image/png');
        $photo = DesktopPhoto::query()->findOrFail($saved['id']);
        $master = imagecreatefromstring(Storage::disk('r2_desktop_photos')->get($photo->object_key));
        $exported = imagecreatefromstring($image->getContent());
        $this->assertSame([24, 24], [imagesx($exported), imagesy($exported)]);
        $this->assertSame(imagecolorat($master, 12, 12), imagecolorat($exported, 12, 12));

        parse_str(parse_url($saved['share_url'], PHP_URL_QUERY), $pageQuery);
        parse_str(parse_url($imageUrl, PHP_URL_QUERY), $imageQuery);
        $this->assertSame($pageQuery['expires'], $imageQuery['expires']);
        $this->travel(6)->minutes();
        $this->get($saved['share_url'])->assertForbidden();
        $this->get($imageUrl)->assertForbidden();
    }

    public function test_local_gallery_accepts_activated_trials_and_keeps_test_photos_separate(): void
    {
        $this->app->instance('env', 'local');
        $plan = $this->desktopPlan('photobooth-pro');
        $trial = $plan->product->plans()->create([
            'name' => 'Trial', 'price' => 0, 'kind' => 'trial', 'duration_days' => 7, 'allow_photo_storage' => false,
        ]);
        [$owner, $key] = $this->license($trial);
        [, $otherKey] = $this->license($trial);
        $this->getJson(self::URL, $this->headers($key))->assertForbidden();
        Storage::fake('local')->buildTemporaryUrlsUsing(
            fn ($path, $expires) => url(URL::temporarySignedRoute('storage.local', $expires, ['path' => $path], absolute: false)),
        );
        config(['photobooth.desktop_local_gallery' => true]);

        $data = ['upload_id' => (string) Str::uuid(), 'photo' => UploadedFile::fake()->image('photo.png', 100, 100)];
        $photo = $this->post(self::URL, $data, $this->headers($key))->assertCreated()
            ->assertJsonPath('data.local_gallery', true)->json('data');
        $this->post(self::URL, $data, $this->headers($key))->assertOk()->assertJsonPath('data.id', $photo['id']);
        $path = DesktopPhoto::query()->findOrFail($photo['id'])->object_key;
        $this->assertStringStartsWith("desktop/photo-tests/{$owner->id}/", $path);
        Storage::disk('local')->assertExists($path);
        Storage::disk('r2_desktop_photos')->assertMissing($path);
        $this->get($photo['url'])->assertOk();
        $this->getJson(self::URL, $this->headers($key))->assertOk()->assertJsonPath('meta.local_gallery', true);
        $this->getJson(self::URL.'/'.$photo['id'].'/download', $this->headers($otherKey))->assertNotFound();
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.4'])->getJson(self::URL, $this->headers($key))->assertForbidden();
        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])->deleteJson(self::URL.'/'.$photo['id'], headers: $this->headers($key))->assertNoContent();
        Storage::disk('local')->assertMissing($path);
    }

    public function test_per_plan_allow_photo_storage_and_plan_duration_control_cloud_desktop_gallery(): void
    {
        $admin = User::factory()->create(['role' => UserRole::Admin]);
        $paidPlan = $this->desktopPlan();

        // Admin creates a 0đ plan with duration_days=0 (lifetime) and allow_photo_storage=true (default).
        $freePlanId = $this->actingAs($admin, 'web')->postJson('/api/v1/admin/software/plans', [
            'name' => 'Gói dùng thử demo',
            'kind' => 'free',
            'price' => 0,
            'duration_days' => 0,
            'is_active' => true,
            'allow_photo_storage' => true,
        ])->assertCreated()
            ->assertJsonPath('data.duration_days', null)
            ->assertJsonPath('data.allow_photo_storage', true)
            ->json('data.id');
        $freePlan = SoftwarePlan::query()->findOrFail($freePlanId);

        [, $freeKey] = $this->license($freePlan);
        [, $monthlyKey] = $this->license($paidPlan);
        [, $unpaidPaidKey] = $this->license($paidPlan, false);

        // Both active plans with allow_photo_storage=true can save & list photos; unpaid paid plan stays blocked.
        $this->post(self::URL, [
            'upload_id' => (string) Str::uuid(),
            'photo' => UploadedFile::fake()->image('free-shot.png', 80, 80),
        ], $this->headers($freeKey))->assertCreated();
        $this->getJson(self::URL, $this->headers($freeKey))->assertOk()->assertJsonCount(1, 'data');
        $this->getJson(self::URL, $this->headers($monthlyKey))->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::URL, $this->headers($unpaidPaidKey))->assertForbidden();

        // Admin turns OFF photo storage on the free plan: cloud gallery immediately returns 403.
        $this->actingAs($admin, 'web')->patchJson('/api/v1/admin/software/plans/'.$freePlan->id, [
            'name' => $freePlan->name,
            'kind' => 'free',
            'price' => 0,
            'duration_days' => 0,
            'is_active' => true,
            'allow_photo_storage' => false,
        ])->assertOk()->assertJsonPath('data.allow_photo_storage', false);
        $this->getJson(self::URL, $this->headers($freeKey))->assertForbidden();

        // Re-enable photo storage on the 0-day (lifetime) free plan.
        $this->actingAs($admin, 'web')->patchJson('/api/v1/admin/software/plans/'.$freePlan->id, [
            'name' => $freePlan->name,
            'kind' => 'free',
            'price' => 0,
            'duration_days' => 0,
            'is_active' => true,
            'allow_photo_storage' => true,
        ])->assertOk()->assertJsonPath('data.allow_photo_storage', true);

        // Travel past 30 days: 30-day monthly plan expires for BOTH access key & photo gallery;
        // 0-day lifetime free plan stays active for BOTH access key & photo gallery.
        $this->travel(31)->days();
        $this->postJson('/api/v1/licenses/verify', ['key' => $monthlyKey, 'device' => 'activated-device'])
            ->assertOk()->assertJsonPath('data.valid', false);
        $this->getJson(self::URL, $this->headers($monthlyKey))->assertForbidden();

        $this->postJson('/api/v1/licenses/verify', ['key' => $freeKey, 'device' => 'activated-device'])
            ->assertOk()->assertJsonPath('data.valid', true);
        $this->getJson(self::URL, $this->headers($freeKey))->assertOk()->assertJsonCount(1, 'data');
    }

    private function desktopPlan(string $slug = 'myfcam-photobooth-desktop'): SoftwarePlan
    {
        return SoftwareProduct::query()->create(['name' => 'Photo Booth Desktop', 'slug' => $slug, 'is_active' => true])
            ->plans()->create(['name' => 'Tháng', 'price' => 99000, 'kind' => 'monthly', 'duration_days' => 30]);
    }

    private function license(SoftwarePlan $plan, bool $paid = true): array
    {
        $user = User::factory()->create();
        $key = 'MFC-'.bin2hex(random_bytes(24));
        SoftwarePurchase::query()->create([
            'user_id' => $user->id, 'software_plan_id' => $plan->id, 'code' => 'QA-'.Str::random(12), 'amount' => $plan->price,
            'kind' => $plan->kind, 'device_limit' => 1, 'status' => $paid ? 'paid' : 'unpaid',
        ]);
        $license = SoftwareLicense::query()->create([
            'user_id' => $user->id, 'software_plan_id' => $plan->id, 'key_hash' => hash('sha256', $key),
            'device_limit' => 1, 'expires_at' => $plan->duration_days === null ? null : now()->addDays($plan->duration_days),
        ]);
        $this->postJson('/api/v1/licenses/verify', ['key' => $key, 'device' => 'activated-device'])->assertJsonPath('data.valid', true);

        return [$user, $key, $license];
    }

    private function headers(string $key): array
    {
        return ['Accept' => 'application/json', 'Authorization' => 'Bearer '.$key, 'X-MYFCam-Device' => 'activated-device'];
    }
}
