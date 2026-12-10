import { useEffect, useState } from 'react';
import { paymentLabels } from '../../components/OrderActions';
import Pagination from '../../components/Pagination';
import { Icon, Loader } from '../../components/UI';
import { rentalLabels } from '../../utils/rentals';
import { adminService } from '../../services/adminService';
import { useShop } from '../../state/ShopContext';
import { statuses } from '../../utils/shop';
import { useAccess } from '../commerce/shared';

const activeLabels = { active: 'Đang hoạt động', inactive: 'Tạm ẩn' };
const orderLabels = Object.fromEntries(
  Object.entries(statuses).map(([key, [label]]) => [key, label]),
);
const licenseLabels = { active: 'Đang hiệu lực', expired: 'Hết hạn', revoked: 'Đã thu hồi' };
const periods = { day: 'Hôm nay', month: 'Tháng này', year: 'Năm nay' };
const rowsPerPage = 20;

const reports = [
  { key: 'revenue', label: 'Doanh thu tổng hợp', icon: 'wallet', byPeriod: true },
  { key: 'products', label: 'Sản phẩm', icon: 'camera', byDate: true, states: activeLabels },
  { key: 'inventory', label: 'Tồn kho', icon: 'boxes-stacked', states: activeLabels },
  {
    key: 'sales_orders',
    label: 'Đơn bán hàng',
    icon: 'bag-shopping',
    byDate: true,
    states: orderLabels,
  },
  {
    key: 'rental_orders',
    label: 'Đơn cho thuê',
    icon: 'calendar-check',
    byDate: true,
    states: rentalLabels,
  },
  { key: 'customers', label: 'Khách hàng', icon: 'users', byDate: true },
  {
    key: 'software',
    label: 'Phần mềm Photo Booth',
    icon: 'desktop',
    byDate: true,
    states: activeLabels,
  },
  {
    key: 'licenses_subscriptions',
    label: 'Bản quyền và gói thuê bao',
    icon: 'key',
    byDate: true,
    states: licenseLabels,
  },
];

export default function BackendReportsPanel() {
  const [selected, setSelected] = useState(reports[0]);
  const can = useAccess();

  return (
    <div className="dash-panel dash-backend-reports">
      <div className="dash-report-types" role="group" aria-label="Loại báo cáo">
        {reports.map((report) => (
          <button
            key={report.key}
            type="button"
            aria-pressed={report === selected}
            className="dash-button secondary"
            onClick={() => setSelected(report)}
          >
            <Icon name={report.icon} />
            {report.label}
          </button>
        ))}
      </div>
      <ReportWorkspace
        key={selected.key}
        report={selected}
        canPreview={can('reports.view')}
        canExport={can('reports.export')}
      />
    </div>
  );
}

function ReportWorkspace({ report, canPreview, canExport }) {
  const { toast } = useShop();
  const [defaults] = useState(() => ({
    ...(report.byPeriod && { period: 'month' }),
    ...(report.byDate && { from: '', to: '' }),
    ...(report.states && { status: '' }),
  }));
  const [draft, setDraft] = useState(defaults);
  const [request, setRequest] = useState({ filters: defaults });
  const [result, setResult] = useState(null);
  const [lastData, setLastData] = useState(null);
  const [filterError, setFilterError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const preview = result?.request === request ? result : null;
  const loading = canPreview && !preview;
  const initialLoading = loading && !lastData;
  const refreshing = loading && Boolean(lastData);
  const dirty = Object.keys(defaults).some((key) => draft[key] !== request.filters[key]);

  useEffect(() => {
    if (!canPreview) return;
    const controller = new AbortController();
    adminService
      .getReportPreview(report.key, request.filters, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ request, data });
          setLastData(data);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ request, error });
      });
    return () => controller.abort();
  }, [canPreview, report.key, request]);

  function changeFilter(event) {
    const { name, value } = event.target;
    setDraft((filters) => ({ ...filters, [name]: value }));
    setFilterError('');
  }

  function apply(filters) {
    setFilterError('');
    setPage(1);
    setRequest({ filters });
  }

  async function exportReport() {
    if (!canExport || exporting || dirty || loading) return;
    setExporting(true);
    try {
      const filename = await adminService.downloadReportExcel(report.key, request.filters);
      toast(`Đã tải ${filename}.`, 'success');
    } catch (error) {
      toast(error.message || 'Không thể xuất báo cáo Excel.', 'error');
    } finally {
      setExporting(false);
    }
  }

  const dataset = preview?.error ? null : (preview?.data ?? lastData);
  const rows = dataset?.rows ?? [];
  const columns = dataset?.columns ?? [];

  return (
    <section className="dash-report-workspace" aria-labelledby="dash-report-title">
      <div className="dash-report-topline">
        <h2 id="dash-report-title">{report.label}</h2>
        {canExport && (
          <button
            className="dash-button primary"
            type="button"
            disabled={
              exporting ||
              loading ||
              dirty ||
              Boolean(preview?.error) ||
              dataset?.module_ready === false
            }
            onClick={exportReport}
          >
            <Icon name="file-excel" /> {exporting ? 'Đang xuất…' : 'Xuất Excel (.xlsx)'}
          </button>
        )}
      </div>

      <form
        className="dash-report-filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.from && draft.to && draft.from > draft.to) {
            setFilterError('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
            return;
          }
          apply(draft);
        }}
      >
        {report.byPeriod && (
          <label>
            Kỳ báo cáo
            <select
              className="pba-select"
              name="period"
              value={draft.period}
              onChange={changeFilter}
            >
              {Object.entries(periods).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        {report.byDate && (
          <>
            <label>
              Từ ngày
              <input
                type="date"
                className="pba-select"
                name="from"
                value={draft.from}
                onChange={changeFilter}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                className="pba-select"
                name="to"
                value={draft.to}
                onChange={changeFilter}
              />
            </label>
          </>
        )}
        {report.states && (
          <label>
            Trạng thái
            <select
              className="pba-select"
              name="status"
              value={draft.status}
              onChange={changeFilter}
            >
              <option value="">Tất cả</option>
              {Object.entries(report.states).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="dash-report-filter-actions">
          <button className="dash-button secondary" type="submit">
            <Icon name={canPreview ? 'magnifying-glass' : 'filter'} />{' '}
            {canPreview ? 'Xem dữ liệu' : 'Áp dụng bộ lọc'}
          </button>
          {(dirty ||
            Object.keys(defaults).some((key) => defaults[key] !== request.filters[key])) && (
            <button
              className="dash-button secondary"
              type="button"
              onClick={() => {
                setDraft(defaults);
                apply(defaults);
              }}
            >
              Đặt lại
            </button>
          )}
        </div>
      </form>
      {filterError ? (
        <p className="dash-error-note" role="alert">
          {filterError}
        </p>
      ) : (
        dirty && <p className="dash-report-note">Áp dụng bộ lọc để cập nhật báo cáo.</p>
      )}
      {report.byPeriod && (
        <p className="dash-report-note">
          Các khoản chưa thanh toán và tiền cọc phản ánh số dư hiện tại.
        </p>
      )}

      {!canPreview ? (
        <p className="dash-report-note">
          Tài khoản của bạn có quyền xuất Excel. Quyền xem trước được cấp riêng.
        </p>
      ) : initialLoading ? (
        <Loader text="Đang tải báo cáo…" />
      ) : preview?.error ? (
        <div className="dash-error-note" role="alert">
          {preview.error.message || 'Không thể tải báo cáo.'}{' '}
          <button
            type="button"
            className="dash-button secondary"
            onClick={() => apply(request.filters)}
          >
            Thử lại
          </button>
        </div>
      ) : dataset?.module_ready === false ? (
        <p className="dash-report-note" role="status">
          Nguồn dữ liệu của báo cáo này chưa sẵn sàng.
        </p>
      ) : !rows.length ? (
        <p className="dash-report-note" role="status">
          Không có bản ghi phù hợp với bộ lọc đã áp dụng.
        </p>
      ) : (
        <div className={refreshing ? 'dash-refreshing' : undefined} aria-busy={refreshing || undefined}>
          <p className="dash-report-note" role="status">
            {rows.length.toLocaleString('vi-VN')} bản ghi
          </p>
          <div
            className="table-scroll"
            role="region"
            aria-label="Bảng dữ liệu báo cáo"
            tabIndex={0}
          >
            <table className="dash-table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.key} scope="col">
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice((page - 1) * rowsPerPage, page * rowsPerPage).map((row, index) => (
                  <tr key={row.id ?? row.source ?? index}>
                    {columns.map(({ key }) => {
                      const value = row[key];
                      const label =
                        key === 'status'
                          ? report.states?.[value]
                          : key === 'payment_status'
                            ? paymentLabels[value]
                            : undefined;
                      return (
                        <td key={key}>
                          {label ??
                            (typeof value === 'number'
                              ? value.toLocaleString('vi-VN')
                              : String(value ?? '—'))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            admin
            meta={{ current_page: page, last_page: Math.ceil(rows.length / rowsPerPage) }}
            onChange={setPage}
          />
        </div>
      )}
    </section>
  );
}
