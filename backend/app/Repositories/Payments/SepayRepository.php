<?php

namespace App\Repositories\Payments;

use App\Models\SepayConnection;
use App\Models\SepayIntent;
use App\Models\SepayReceipt;
use App\Models\SepayScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class SepayRepository
{
    public function scope(string $id, bool $lock = false): ?SepayScope
    {
        if ($lock) {
            SepayScope::query()->firstOrCreate(['id' => $id]);
        }

        return SepayScope::query()->when($lock, fn ($query) => $query->lockForUpdate())->find($id);
    }

    public function connection(?int $id, bool $lock = false): ?SepayConnection
    {
        return $id === null ? null : SepayConnection::query()->when($lock, fn ($query) => $query->lockForUpdate())->find($id);
    }

    public function byPublicId(string $id, bool $lock = false): SepayConnection
    {
        return SepayConnection::query()->where('public_id', $id)
            ->when($lock, fn ($query) => $query->lockForUpdate())->firstOrFail();
    }

    public function retiredConnections(string $scope): array
    {
        return SepayConnection::query()->where('scope_id', $scope)->where('status', 'retired')
            ->latest('id')->limit(10)->get()->all();
    }

    public function createConnection(array $data): SepayConnection
    {
        return SepayConnection::query()->create($data);
    }

    public function sourced(string $scope, string $kind, string $source, bool $lock = false): ?SepayIntent
    {
        return SepayIntent::query()->where(['scope_id' => $scope, 'kind' => $kind, 'source' => $source])
            ->when($lock, fn ($query) => $query->lockForUpdate())->first();
    }

    public function intentByCode(string $code): ?SepayIntent
    {
        return SepayIntent::query()->where('code', $code)->lockForUpdate()->first();
    }

    public function latestDiagnostic(string $scope, int $connectionId): ?SepayIntent
    {
        return SepayIntent::query()->where('scope_id', $scope)->where('connection_id', $connectionId)
            ->where('kind', 'diagnostic')->latest('id')->first();
    }

    public function diagnostic(string $scope, string $reference): ?SepayIntent
    {
        return SepayIntent::query()->where(['scope_id' => $scope, 'kind' => 'diagnostic', 'code' => $reference])->first();
    }

    public function createIntent(array $data): SepayIntent
    {
        return SepayIntent::query()->create($data);
    }

    public function receipt(string $scope, string $mode, string $id, array $data): SepayReceipt
    {
        return SepayReceipt::query()->firstOrCreate(['scope_id' => $scope, 'mode' => $mode, 'transaction_id' => $id], $data);
    }

    public function fulfillmentIds(): array
    {
        return SepayIntent::query()->where('state', 'received')
            ->where(fn ($query) => $query->whereNull('retry_at')->orWhere('retry_at', '<=', now()))
            ->oldest('id')->limit(50)->pluck('id')->all();
    }

    public function lockIntent(int $id): ?SepayIntent
    {
        return SepayIntent::query()->lockForUpdate()->find($id);
    }

    public function history(string $scope): LengthAwarePaginator
    {
        return SepayIntent::query()->where('scope_id', $scope)
            ->with(['receipts' => fn ($receipts) => $receipts->latest('id')->limit(10)])
            ->withCount('receipts')->withSum('receipts', 'amount')
            ->latest()->orderByDesc('id')->paginate(25);
    }
}
