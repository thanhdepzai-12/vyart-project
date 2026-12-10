<?php

namespace App\Services\AdminDashboard;

use App\Models\User;
use App\Repositories\AdminDashboard\AdminReportRepository;
use Illuminate\Validation\ValidationException;

class AdminReportService
{
    public function __construct(
        private readonly AdminReportRepository $reports,
        private readonly AdminPermissionService $permissions,
        private readonly XlsxWorkbookWriter $xlsx,
        private readonly AuditLogService $audit,
    ) {}

    public function preview(User $actor, string $type, array $filters = []): array
    {
        $this->permissions->authorize($actor, 'reports.view');
        $this->assertValidType($type);

        return $this->reports->buildDataset($type, $filters);
    }

    /**
     * @return array{filename: string, binary: string, row_count: int}
     */
    public function exportExcel(User $actor, string $type, array $filters = []): array
    {
        $this->permissions->authorize($actor, 'reports.export');
        $this->assertValidType($type);

        $dataset = $this->reports->buildDataset($type, $filters);
        $exportedAt = now('Asia/Bangkok');
        $period = match ($filters['period'] ?? 'month') {
            'day' => 'Hôm nay',
            'year' => 'Năm nay',
            default => 'Tháng này',
        };
        $metaSheet = [
            'name' => 'ThongTin',
            'columns' => [
                ['key' => 'field', 'label' => 'Thông tin báo cáo'],
                ['key' => 'value', 'label' => 'Giá trị'],
            ],
            'rows' => [
                ['field' => 'Tiêu đề', 'value' => $dataset['title']],
                ['field' => 'Loại báo cáo', 'value' => $dataset['type']],
                ['field' => 'Người xuất', 'value' => $actor->email],
                ['field' => 'Thời điểm xuất (UTC+7)', 'value' => $exportedAt->format('Y-m-d H:i:s')],
                ...($type === 'revenue' ? [['field' => 'Kỳ báo cáo', 'value' => $period]] : []),
                ['field' => 'Từ ngày', 'value' => $filters['from'] ?? 'Đầu kỳ'],
                ['field' => 'Đến ngày', 'value' => $filters['to'] ?? 'Hiện tại'],
                ['field' => 'Trạng thái lọc', 'value' => $filters['status'] ?? 'Tất cả'],
                ['field' => 'Số bản ghi', 'value' => count($dataset['rows'])],
            ],
        ];

        $dataSheet = [
            'name' => 'DuLieu',
            'columns' => $dataset['columns'],
            'rows' => $dataset['rows'],
        ];

        $binary = $this->xlsx->build([$dataSheet, $metaSheet]);
        $filename = sprintf('myfcam-report-%s-%s.xlsx', $type, $exportedAt->format('Ymd-His'));

        $this->audit->record(
            actor: $actor,
            module: 'reports',
            action: 'report.exported',
            targetType: 'report',
            targetId: $type,
            description: "Xuất báo cáo Excel {$dataset['title']}",
            metadata: ['filters' => $filters, 'row_count' => count($dataset['rows'])],
        );

        return [
            'filename' => $filename,
            'binary' => $binary,
            'row_count' => count($dataset['rows']),
        ];
    }

    private function assertValidType(string $type): void
    {
        if (! in_array($type, AdminReportRepository::SUPPORTED_TYPES, true)) {
            throw ValidationException::withMessages([
                'type' => ['Loại báo cáo không hợp lệ.'],
            ]);
        }
    }
}
