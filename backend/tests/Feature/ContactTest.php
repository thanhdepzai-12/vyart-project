<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ContactTest extends TestCase
{
    public function test_contact_form_sends_email_via_resend_to_configured_recipient(): void
    {
        config([
            'services.resend.key' => 're_test_key',
            'services.resend.purchase_from_address' => 'donhang@vyart.site',
            'services.resend.purchase_from_name' => 'VYART',
            'services.resend.contact_to_address' => 'mrthanh2006@gmail.com',
        ]);

        Http::fake([
            'https://api.resend.com/emails' => Http::response(['id' => 're_contact_123'], 200),
        ]);

        $response = $this->postJson('/api/v1/contact', [
            'from_name' => 'Nguyễn Tiến Thành',
            'reply_to' => 'khach@example.com',
            'phone_number' => '0912 345 678',
            'subject' => 'Hỗ trợ kỹ thuật',
            'message' => 'Mình cần tư vấn chọn ống kính chân dung cho Canon EOS R50.',
        ]);

        $response->assertOk()
            ->assertJson([
                'success' => true,
                'message' => 'Đã gửi tin nhắn cho VYART.',
                'data' => ['id' => 're_contact_123'],
            ]);

        Http::assertSent(function (Request $request): bool {
            return $request->url() === 'https://api.resend.com/emails'
                && $request->hasHeader('Authorization', 'Bearer re_test_key')
                && $request['to'] === ['mrthanh2006@gmail.com']
                && $request['reply_to'] === 'khach@example.com'
                && str_contains((string) $request['subject'], 'Hỗ trợ kỹ thuật')
                && str_contains((string) $request['html'], 'Canon EOS R50');
        });
    }

    public function test_contact_form_validates_required_fields(): void
    {
        $response = $this->postJson('/api/v1/contact', [
            'from_name' => '',
            'reply_to' => 'khong-hop-le',
            'phone_number' => 'abc',
            'subject' => '',
            'message' => 'a',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['from_name', 'reply_to', 'phone_number', 'subject', 'message']);
    }

    public function test_contact_form_returns_503_when_resend_rejects_request(): void
    {
        config([
            'services.resend.key' => 're_test_key',
            'services.resend.purchase_from_address' => 'donhang@vyart.site',
            'services.resend.contact_to_address' => 'mrthanh2006@gmail.com',
        ]);

        Http::fake([
            'https://api.resend.com/emails' => Http::response(['message' => 'Invalid API key'], 403),
        ]);

        $response = $this->postJson('/api/v1/contact', [
            'from_name' => 'Khách hàng test',
            'reply_to' => 'khach@example.com',
            'phone_number' => '0900000000',
            'subject' => 'Thắc mắc đơn hàng',
            'message' => 'Kiểm tra trạng thái đơn hàng.',
        ]);

        $response->assertStatus(503)
            ->assertJson(['success' => false]);
    }
}
