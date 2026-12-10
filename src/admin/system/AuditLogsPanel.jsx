import { useEffect, useState } from 'react';
import { Icon, Loader } from '../../components/UI';
import { PanelHeading, SearchField } from '../Shared';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { adminService } from '../../services/adminService';
import { formatDate } from '../../utils/shop';

const MODULES = [
  { value: '', label: 'Tất cả phân hệ' },
  { value: 'staff', label: 'Nhân viên & Phân quyền' },
  { value: 'catalog', label: 'Danh mục & Thương hiệu' },
  { value: 'settings', label: 'Cài đặt hệ thống' },
  { value: 'reports', label: 'Báo cáo & Xuất Excel' },
  { value: 'photobooth', label: 'Photo Booth' },
  { value: 'orders', label: 'Đơn hàng' },
  { value: 'rentals', label: 'Cho thuê' },
];

export default function AuditLogsPanel() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [moduleFilter, setModuleFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const debouncedActor = useDebouncedValue(actorFilter.trim(), 300);
  const filterKey = `${debouncedActor}|${moduleFilter}|${from}|${to}`;
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  if (pageState.filterKey !== filterKey) setPageState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const setPage = (nextPage) =>
    setPageState((prev) => ({
      filterKey,
      page: typeof nextPage === 'function' ? nextPage(prev.filterKey === filterKey ? prev.page : 1) : nextPage,
    }));
  const [reloadTick, setReloadTick] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    adminService
      .getAuditLogs(
        {
          module: moduleFilter,
          actor: debouncedActor,
          from,
          to,
          page,
          per_page: 20,
        },
        { signal: controller.signal },
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setLogs(res.items || []);
        setMeta(res.meta || null);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải nhật ký hoạt động.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [debouncedActor, from, moduleFilter, page, reloadTick, to]);

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Nhật ký hoạt động (Audit Log)"
        subtitle="Ghi nhận lịch sử thay đổi phân quyền, danh mục, cấu hình và xuất báo cáo. Mật khẩu, token và license key tự động được che giấu."
      >
        <button
          type="button"
          className="dash-button secondary"
          onClick={() => setReloadTick((value) => value + 1)}
        >
          <Icon name="rotate" /> Làm mới
        </button>
      </PanelHeading>

      <div className="pba-filters dash-audit-filters">
        <SearchField
          value={actorFilter}
          onChange={setActorFilter}
          placeholder="Lọc theo email người thực hiện..."
        />
        <select
          aria-label="Lọc theo phân hệ"
          className="pba-select"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
        >
          {MODULES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Nhật ký từ ngày"
          className="pba-select"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <input
          type="date"
          aria-label="Nhật ký đến ngày"
          className="pba-select"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>

      {loading && !hasLoaded ? (
        <Loader text="Đang tải nhật ký hoạt động..." />
      ) : error && !hasLoaded ? (
        <div className="dash-error-note" role="alert">
          <Icon name="circle-exclamation" /> {error}
        </div>
      ) : (
        <div className={loading ? 'dash-refreshing' : undefined} aria-busy={loading || undefined}>
          {error && (
            <div className="dash-error-note" role="alert">
              <Icon name="circle-exclamation" /> {error}
            </div>
          )}
          {logs.length === 0 ? (
            <div className="empty-state">
              <p>Chưa có bản ghi nhật ký phù hợp bộ lọc.</p>
            </div>
          ) : (
            <>
              <div className="table-scroll">
                <table className="pba-table">
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Người thực hiện</th>
                      <th>Phân hệ</th>
                      <th>Hành động</th>
                      <th>Mô tả</th>
                      <th>IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((entry) => (
                      <tr key={entry.id}>
                        <td>{formatDate(entry.created_at)}</td>
                        <td>
                          <strong>{entry.actor_email || 'System'}</strong>
                          {entry.actor_role && <small className="pba-subline">{entry.actor_role}</small>}
                        </td>
                        <td><code>{entry.module}</code></td>
                        <td><code>{entry.action}</code></td>
                        <td>{entry.description || '—'}</td>
                        <td><small>{entry.ip_address || '—'}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {meta && meta.last_page > 1 && (
                <div className="pb-pagination">
                  <button
                    type="button"
                    className="dash-button secondary"
                    disabled={loading || page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Trang trước
                  </button>
                  <span>
                    Trang {meta.current_page} / {meta.last_page}
                  </span>
                  <button
                    type="button"
                    className="dash-button secondary"
                    disabled={loading || page >= meta.last_page}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
