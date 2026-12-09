import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Loader, Overlay } from '../../components/UI';
import { ConfirmDelete, ImagePreview, PanelHeading, SearchField } from '../Shared';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { useShop } from '../../state/ShopContext';
import { photoboothService } from '../../services/photoboothService';
import FrameFormView from './FrameFormView';

const SUBTABS = [
  { key: 'overview', label: 'Tổng quan & Thống kê', icon: 'chart-line' },
  { key: 'frames', label: 'Quản lý khung ảnh', icon: 'border-all' },
  { key: 'categories', label: 'Danh mục khung', icon: 'tags' },
  { key: 'settings', label: 'Cài đặt Photo Booth', icon: 'sliders' },
];

export default function PhotoBoothPanel({ initialTab = 'overview', initialFrameMode = null, editFrameId = null }) {
  const navigate = useNavigate();
  const { toast } = useShop();

  const [tab, setTab] = useState(initialTab);
  const [frameMode, setFrameMode] = useState(initialFrameMode); // null | 'create' | 'edit'
  const [editingId, setEditingId] = useState(editFrameId);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setFrameMode(initialFrameMode);
    setEditingId(editFrameId);
  }, [initialFrameMode, editFrameId]);

  function openCreateFrame() {
    setTab('frames');
    setEditingId(null);
    setFrameMode('create');
    navigate('/admin/photobooth/frames/create');
  }

  function openEditFrame(id) {
    setTab('frames');
    setEditingId(id);
    setFrameMode('edit');
    navigate(`/admin/photobooth/frames/${id}/edit`);
  }

  function closeFrameForm() {
    setFrameMode(null);
    setEditingId(null);
    navigate('/admin/photobooth/frames');
  }

  return (
    <div className="pba-module">
      <div className="pba-subnav" role="tablist" aria-label="Phân hệ Photo Booth">
        {SUBTABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key && !frameMode}
            className={`pba-subtab ${tab === item.key ? 'active' : ''}`}
            onClick={() => {
              setFrameMode(null);
              setEditingId(null);
              setTab(item.key);
              if (item.key === 'frames') navigate('/admin/photobooth/frames');
              else if (item.key === 'categories') navigate('/admin/photobooth/categories');
              else navigate('/admin?view=photobooth');
            }}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {frameMode === 'create' || frameMode === 'edit' ? (
        <FrameFormView
          frameId={frameMode === 'edit' ? editingId : null}
          onSaved={closeFrameForm}
          onCancel={closeFrameForm}
        />
      ) : tab === 'overview' ? (
        <StatisticsTab onCreateFrame={openCreateFrame} />
      ) : tab === 'frames' ? (
        <FramesTab onCreate={openCreateFrame} onEdit={openEditFrame} toast={toast} />
      ) : tab === 'categories' ? (
        <CategoriesTab toast={toast} />
      ) : (
        <SettingsTab toast={toast} />
      )}
    </div>
  );
}

function StatisticsTab({ onCreateFrame }) {
  const [period, setPeriod] = useState('month');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    photoboothService
      .getAdminStatistics({ period }, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setStats(res);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải thống kê Photo Booth.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [period]);

  const series = stats?.usage_series || [];
  const maxVal = Math.max(1, ...series.map((item) => Number(item.started || 0)));

  return (
    <div className="pba-stack">
      <div className="dash-panel">
        <PanelHeading
          title="Thống kê Photo Booth Studio"
          subtitle="Số liệu truy vấn trực tiếp từ MySQL. Quyền xem thống kê không truy cập ảnh cá nhân của khách hàng."
        >
          <select
            aria-label="Chu kỳ thống kê"
            className="pba-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="day">Theo ngày (14 ngày gần nhất)</option>
            <option value="month">Theo tháng (6 tháng gần nhất)</option>
            <option value="year">Theo năm</option>
          </select>
          <button type="button" className="dash-button primary" onClick={onCreateFrame}>
            <Icon name="plus" /> Thêm khung ảnh
          </button>
        </PanelHeading>

        {loading && !stats ? (
          <Loader text="Đang tổng hợp thống kê Photo Booth..." />
        ) : error && !stats ? (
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
            <div className="pba-kpi-grid">
              <div className="pba-kpi-card">
                <span>Tổng lượt bắt đầu phiên</span>
                <strong>{Number(stats?.total_sessions || 0).toLocaleString('vi-VN')}</strong>
                <small>Khách bắt đầu trải nghiệm</small>
              </div>
              <div className="pba-kpi-card">
                <span>Phiên chụp hoàn thành</span>
                <strong>{Number(stats?.completed_sessions || 0).toLocaleString('vi-VN')}</strong>
                <small>
                  Tỷ lệ hoàn thành: {Number(stats?.completion_rate || 0).toFixed(1)}%
                </small>
              </div>
              <div className="pba-kpi-card">
                <span>Khung ảnh đang hoạt động</span>
                <strong>{Number(stats?.active_frames || 0).toLocaleString('vi-VN')}</strong>
                <small>Tổng {Number(stats?.total_frames || 0)} khung</small>
              </div>
              <div className="pba-kpi-card">
                <span>Ảnh khách đã lưu</span>
                <strong>{Number(stats?.saved_photos || 0).toLocaleString('vi-VN')}</strong>
                <small>
                  Dung lượng: {formatBytes(Number(stats?.storage_bytes || 0))}
                </small>
              </div>
            </div>

            <div className="pba-stats-split">
              <div className="pba-chart-box">
                <h3>Lượt sử dụng theo chu kỳ</h3>
                {series.length === 0 ? (
                  <p className="muted-text">Chưa có dữ liệu phiên chụp trong khoảng thời gian này.</p>
                ) : (
                  <div className="pba-bars">
                    {series.map((item) => (
                      <div className="pba-bar-col" key={item.label}>
                        <div className="pba-bar-track">
                          <div
                            className="pba-bar-started"
                            style={{ height: `${Math.max(4, (item.started / maxVal) * 100)}%` }}
                            title={`Bắt đầu: ${item.started}`}
                          />
                          <div
                            className="pba-bar-completed"
                            style={{ height: `${Math.max(4, (item.completed / maxVal) * 100)}%` }}
                            title={`Hoàn thành: ${item.completed}`}
                          />
                        </div>
                        <small>{item.label}</small>
                        <strong>{item.completed}/{item.started}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pba-top-frames">
                <h3>Khung ảnh dùng nhiều nhất</h3>
                {(stats?.top_frames || []).length === 0 ? (
                  <p className="muted-text">Chưa có dữ liệu lượt chọn khung.</p>
                ) : (
                  <table className="pba-table">
                    <thead>
                      <tr>
                        <th>Khung ảnh</th>
                        <th>Bắt đầu</th>
                        <th>Hoàn thành</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.top_frames.map((item) => (
                        <tr key={item.id}>
                          <td>{item.name}</td>
                          <td>{item.sessions_count}</td>
                          <td>{item.completed_sessions_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FramesTab({ onCreate, onEdit, toast }) {
  const [frames, setFrames] = useState([]);
  const [categories, setCategories] = useState([]);
  const [meta, setMeta] = useState(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const filterKey = `${debouncedSearch}|${categoryFilter}|${statusFilter}`;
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
  const [preview, setPreview] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    photoboothService
      .getAdminCategories({}, { signal: controller.signal })
      .then((cats) => {
        if (!controller.signal.aborted) setCategories(Array.isArray(cats) ? cats : []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    photoboothService
      .getAdminFrames(
        {
          search: debouncedSearch,
          category_id: categoryFilter,
          is_active: statusFilter,
          page,
          per_page: 12,
        },
        { signal: controller.signal },
      )
      .then((framesRes) => {
        if (controller.signal.aborted) return;
        setFrames(framesRes?.items || []);
        setMeta(framesRes?.meta || null);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải danh sách khung ảnh.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [categoryFilter, debouncedSearch, page, reloadTick, statusFilter]);

  const reloadFrames = () => setReloadTick((value) => value + 1);

  async function handleToggleStatus(frame) {
    try {
      const updated = await photoboothService.toggleAdminFrameStatus(frame.id, !frame.is_active);
      setFrames((prev) => prev.map((item) => (item.id === frame.id ? updated : item)));
      toast(
        updated.is_active ? 'Đã bật hiển thị khung ảnh.' : 'Đã ẩn khung ảnh khỏi cửa hàng.',
        'success',
      );
    } catch (err) {
      toast(err.message || 'Không thể đổi trạng thái khung.', 'error');
    }
  }

  async function handleDuplicate(frame) {
    try {
      await photoboothService.duplicateAdminFrame(frame.id);
      toast(`Đã nhân bản khung "${frame.name}".`, 'success');
      reloadFrames();
    } catch (err) {
      toast(err.message || 'Không thể nhân bản khung.', 'error');
    }
  }

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Quản lý khung ảnh Photo Booth"
        subtitle="Upload khung PNG mới, mở Frame Editor để cấu hình tọa độ ô ảnh và quản lý hiển thị."
      >
        <button type="button" className="dash-button primary" onClick={onCreate}>
          <Icon name="plus" /> Thêm khung ảnh mới
        </button>
      </PanelHeading>

      <div className="pba-filters">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Tìm theo tên khung..."
        />
        <select
          aria-label="Lọc theo danh mục"
          className="pba-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">Tất cả danh mục</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Lọc theo trạng thái"
          className="pba-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="1">Đang hiển thị</option>
          <option value="0">Đang ẩn</option>
        </select>
      </div>

      {loading && !hasLoaded ? (
        <Loader text="Đang tải khung ảnh..." />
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
          {frames.length === 0 ? (
            <div className="empty-state">
              <p>Chưa có khung ảnh nào phù hợp.</p>
              <button type="button" className="dash-button primary" onClick={onCreate}>
                Tạo khung đầu tiên
              </button>
            </div>
          ) : (
            <>
          <div className="table-scroll">
            <table className="pba-table">
              <thead>
                <tr>
                  <th>Khung</th>
                  <th>Danh mục</th>
                  <th>Kích thước & Ô</th>
                  <th>Lượt dùng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {frames.map((frame) => (
                  <tr key={frame.id}>
                    <td>
                      <div className="pba-frame-cell">
                        <button
                          type="button"
                          className="pba-thumb-btn"
                          onClick={() =>
                            setPreview({
                              src: frame.frame_url || frame.thumbnail_url,
                              title: frame.name,
                            })
                          }
                        >
                          <img
                            src={frame.thumbnail_url || frame.frame_url}
                            alt={frame.name}
                          />
                        </button>
                        <div>
                          <strong>{frame.name}</strong>
                          <small>
                            {frame.is_featured ? '★ Nổi bật · ' : ''}Thứ tự: {frame.sort_order}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>{frame.category?.name || '—'}</td>
                    <td>
                      <div>
                        {frame.canvas_width} × {frame.canvas_height}
                      </div>
                      <small>{frame.photo_count} ảnh</small>
                    </td>
                    <td>{Number(frame.sessions_count || 0)} lượt</td>
                    <td>
                      <button
                        type="button"
                        className={`pba-status-pill ${frame.is_active ? 'active' : 'inactive'}`}
                        onClick={() => handleToggleStatus(frame)}
                      >
                        {frame.is_active ? 'Đang bật' : 'Đang ẩn'}
                      </button>
                    </td>
                    <td>
                      <div className="pba-row-actions">
                        <button
                          type="button"
                          className="dash-button secondary"
                          onClick={() => onEdit(frame.id)}
                          title="Chỉnh sửa khung & bố cục"
                        >
                          <Icon name="pen-to-square" /> Sửa
                        </button>
                        <button
                          type="button"
                          className="dash-button secondary"
                          onClick={() => handleDuplicate(frame)}
                          title="Nhân bản khung"
                        >
                          <Icon name="copy" />
                        </button>
                        <button
                          type="button"
                          className="dash-button danger"
                          onClick={() => setDeleteTarget(frame)}
                          title="Xóa / lưu trữ khung"
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    </td>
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
                Trang {meta.current_page} / {meta.last_page} ({meta.total} khung)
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

      {preview && (
        <ImagePreview src={preview.src} title={preview.title} close={() => setPreview(null)} />
      )}

      {deleteTarget && (
        <ConfirmDelete
          title="Xóa khung ảnh"
          name={deleteTarget.name}
          note="Khung sẽ bị lưu trữ mềm (soft delete). Các phiên chụp cũ vẫn giữ nguyên snapshot để không bị hỏng dữ liệu."
          remove={async () => {
            await photoboothService.deleteAdminFrame(deleteTarget.id);
            reloadFrames();
          }}
          close={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

function CategoriesTab({ toast }) {
  const [categories, setCategories] = useState([]);
  const [reloadTick, setReloadTick] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | {} | category
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    photoboothService
      .getAdminCategories({}, { signal: controller.signal })
      .then((list) => {
        if (controller.signal.aborted) return;
        setCategories(Array.isArray(list) ? list : []);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải danh mục khung ảnh.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadTick]);

  const reloadCategories = () => setReloadTick((value) => value + 1);

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Danh mục khung ảnh"
        subtitle="Quản lý động các nhóm chủ đề khung (Classic, Vintage, Korean Style, Couple, Tết, v.v.)."
      >
        <button
          type="button"
          className="dash-button primary"
          onClick={() => setEditing({ name: '', description: '', sort_order: 0, is_active: true })}
        >
          <Icon name="plus" /> Thêm danh mục
        </button>
      </PanelHeading>

      {loading && !hasLoaded ? (
        <Loader text="Đang tải danh mục..." />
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
          <div className="table-scroll">
            <table className="pba-table">
              <thead>
                <tr>
                  <th>Tên danh mục</th>
                  <th>Slug</th>
                  <th>Số khung</th>
                  <th>Thứ tự</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td>
                      <strong>{cat.name}</strong>
                      {cat.description && <small className="pba-subline">{cat.description}</small>}
                    </td>
                    <td>
                      <code>{cat.slug}</code>
                    </td>
                    <td>{cat.frames_count ?? 0}</td>
                    <td>{cat.sort_order}</td>
                    <td>
                      <span className={`pba-status-pill ${cat.is_active ? 'active' : 'inactive'}`}>
                        {cat.is_active ? 'Hoạt động' : 'Ẩn'}
                      </span>
                    </td>
                    <td>
                      <div className="pba-row-actions">
                        <button
                          type="button"
                          className="dash-button secondary"
                          onClick={() => setEditing(cat)}
                        >
                          <Icon name="pen-to-square" /> Sửa
                        </button>
                        <button
                          type="button"
                          className="dash-button danger"
                          onClick={() => setDeleteTarget(cat)}
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <CategoryDialog
          initial={editing}
          close={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reloadCategories();
            toast('Đã lưu danh mục khung ảnh.', 'success');
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDelete
          title="Xóa danh mục khung"
          name={deleteTarget.name}
          note="Chỉ xóa được danh mục khi không còn khung ảnh đang sử dụng."
          remove={async () => {
            await photoboothService.deleteAdminCategory(deleteTarget.id);
            reloadCategories();
          }}
          close={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

function CategoryDialog({ initial, close, onSaved }) {
  const { toast } = useShop();
  const [name, setName] = useState(initial.name || '');
  const [description, setDescription] = useState(initial.description || '');
  const [sortOrder, setSortOrder] = useState(initial.sort_order ?? 0);
  const [isActive, setIsActive] = useState(initial.is_active ?? true);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        sort_order: Number(sortOrder) || 0,
        is_active: Boolean(isActive),
      };
      if (initial.id) {
        await photoboothService.updateAdminCategory(initial.id, payload);
      } else {
        await photoboothService.createAdminCategory(payload);
      }
      onSaved();
    } catch (err) {
      toast(err.message || 'Không thể lưu danh mục.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay
      title={initial.id ? 'Chỉnh sửa danh mục khung' : 'Thêm danh mục khung mới'}
      className="dash-dialog"
      close={() => {
        if (!busy) close();
      }}
    >
      <form className="pba-dialog-form" onSubmit={submit}>
        <label className="pbe-field">
          <span>Tên danh mục *</span>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="pbe-field">
          <span>Mô tả</span>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="pbe-field">
          <span>Thứ tự hiển thị</span>
          <input
            type="number"
            min="0"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
          />
        </label>
        <label className="pbe-checkbox">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          <span>Hiển thị trên trang Photo Booth</span>
        </label>
        <div className="dash-form-footer">
          <button type="button" className="dash-button secondary" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button type="submit" className="dash-button primary" disabled={busy}>
            {busy ? 'Đang lưu...' : 'Lưu danh mục'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}

function SettingsTab({ toast }) {
  const [settings, setSettings] = useState({
    max_frame_size_mb: 10,
    max_photo_size_mb: 15,
    max_canvas_width: 4000,
    max_canvas_height: 6000,
    presigned_url_ttl_minutes: 15,
    default_countdown_seconds: 3,
    allow_guest_sessions: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    photoboothService
      .getAdminSettings()
      .then((res) => {
        if (active && res) setSettings((prev) => ({ ...prev, ...res }));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await photoboothService.updateAdminSettings(settings);
      if (updated) setSettings((prev) => ({ ...prev, ...updated }));
      toast('Đã lưu cài đặt Photo Booth.', 'success');
    } catch (err) {
      toast(err.message || 'Không thể lưu cài đặt.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Cài đặt Photo Booth"
        subtitle="Cấu hình giới hạn dung lượng, độ phân giải tối đa và thời hạn đường dẫn tải riêng tư."
      />
      {loading ? (
        <Loader text="Đang tải cấu hình..." />
      ) : (
        <form className="pba-settings-form" onSubmit={handleSave}>
          <div className="pbe-meta-grid">
            <label className="pbe-field">
              <span>Dung lượng khung PNG tối đa (MB)</span>
              <input
                type="number"
                min="1"
                max="50"
                value={settings.max_frame_size_mb}
                onChange={(e) =>
                  setSettings({ ...settings, max_frame_size_mb: Number(e.target.value) })
                }
              />
            </label>
            <label className="pbe-field">
              <span>Dung lượng ảnh khách lưu tối đa (MB)</span>
              <input
                type="number"
                min="1"
                max="50"
                value={settings.max_photo_size_mb}
                onChange={(e) =>
                  setSettings({ ...settings, max_photo_size_mb: Number(e.target.value) })
                }
              />
            </label>
            <label className="pbe-field">
              <span>Chiều rộng khung tối đa (px)</span>
              <input
                type="number"
                min="600"
                max="8000"
                value={settings.max_canvas_width}
                onChange={(e) =>
                  setSettings({ ...settings, max_canvas_width: Number(e.target.value) })
                }
              />
            </label>
            <label className="pbe-field">
              <span>Chiều cao khung tối đa (px)</span>
              <input
                type="number"
                min="600"
                max="8000"
                value={settings.max_canvas_height}
                onChange={(e) =>
                  setSettings({ ...settings, max_canvas_height: Number(e.target.value) })
                }
              />
            </label>
            <label className="pbe-field">
              <span>Thời hạn Presigned URL (phút)</span>
              <input
                type="number"
                min="1"
                max="60"
                value={settings.presigned_url_ttl_minutes}
                onChange={(e) =>
                  setSettings({ ...settings, presigned_url_ttl_minutes: Number(e.target.value) })
                }
              />
            </label>
            <label className="pbe-field">
              <span>Đếm ngược mặc định (giây)</span>
              <select
                value={settings.default_countdown_seconds}
                onChange={(e) =>
                  setSettings({ ...settings, default_countdown_seconds: Number(e.target.value) })
                }
              >
                <option value={3}>3 giây</option>
                <option value={5}>5 giây</option>
                <option value={10}>10 giây</option>
              </select>
            </label>
          </div>
          <label className="pbe-checkbox">
            <input
              type="checkbox"
              checked={Boolean(settings.allow_guest_sessions)}
              onChange={(e) =>
                setSettings({ ...settings, allow_guest_sessions: e.target.checked })
              }
            />
            <span>Cho phép khách chưa đăng nhập trải nghiệm chụp và tải ảnh về máy</span>
          </label>
          <div className="dash-form-footer">
            <button type="submit" className="dash-button primary" disabled={saving}>
              <Icon name="floppy-disk" /> {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}
