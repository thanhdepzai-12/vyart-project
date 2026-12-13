<?php

namespace App\Http\Controllers\Api\V1\Payments;

use App\Http\Requests\Payments\SepayBoothRequest;
use App\Http\Requests\Payments\SepayConfigurationRequest;
use App\Http\Resources\Payments\SepayOrderResource;
use App\Services\Payments\SepayBoothService;
use App\Services\Payments\SepayConfigurationService;
use App\Services\Payments\SepayWebhookService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SepayController
{
    public function __construct(
        private readonly SepayConfigurationService $configuration,
        private readonly SepayWebhookService $webhooks,
        private readonly SepayBoothService $booths,
    ) {}

    public function settings(Request $request, string $scope): JsonResponse
    {
        return $this->data($this->configuration->settings($request->user(), $scope));
    }

    public function update(SepayConfigurationRequest $request, string $scope, string $action): JsonResponse
    {
        return $this->data($this->configuration->change($request->user(), $scope, $action, $request->validated()));
    }

    public function orders(Request $request, string $scope): AnonymousResourceCollection
    {
        return SepayOrderResource::collection($this->configuration->history($request->user(), $scope))
            ->additional(['success' => true]);
    }

    public function diagnostic(Request $request, string $scope, string $reference): JsonResponse
    {
        return $this->data($this->configuration->diagnostic($request->user(), $scope, $reference));
    }

    public function webhook(Request $request, string $connection, ?string $channel = null): JsonResponse
    {
        $ips = config('sepay.webhook_ips');
        abort_if($ips && ! in_array($request->ip(), $ips, true), 403);
        $this->webhooks->receive($connection, $channel === 'test', $request->getContent(),
            $request->header('X-SePay-Timestamp'), $request->header('X-SePay-Signature'));

        return response()->json(['success' => true]);
    }

    public function booth(SepayBoothRequest $request): JsonResponse
    {
        return $this->data($this->booths->payment($request->validated()));
    }

    private function data(array $data): JsonResponse
    {
        return response()->json(['success' => true, 'data' => $data])->header('Cache-Control', 'no-store');
    }
}
