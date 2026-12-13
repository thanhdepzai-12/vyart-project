<?php

namespace App\Services\Payments;

use App\Services\Software\LicenseService;

class SepayBoothService
{
    public function __construct(
        private readonly LicenseService $licenses,
        private readonly SepayIntentService $intents,
    ) {}

    public function payment(array $data): array
    {
        $workspace = $data['workspace'];
        abort_unless($this->licenses->verifyKey($data['license_key'], 'booth-'.$workspace, $workspace)['valid'],
            403, 'Bản quyền của booth không còn hiệu lực.');
        $intent = $data['operation'] === 'create'
            ? $this->intents->booth($workspace, $data['order'], $data['amount'], $data['label'])
            : $this->intents->boothStatus($workspace, $data['order'], cancel: $data['operation'] === 'cancel');

        return $this->intents->view($intent);
    }
}
