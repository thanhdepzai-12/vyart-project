import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import FileUpload from '../../../../src/components/common/FileUpload';
import SvgIcon from '../components/SvgIcon';
import PinCodeInput from '../components/PinCodeInput';
import { getRequiredPhotoCount } from '../utils/composer';

const CustomFrameModal = lazy(() => import('./CustomFrameModal'));

const NAV_GROUPS = [
  { label: 'Vận hành', items: [
    { id: 'overview', icon: 'bar-chart', label: 'Tổng quan' },
    { id: 'frames', icon: 'image', label: 'Khung ảnh' },
    { id: 'gallery', icon: 'folder', label: 'Kho ảnh' },
  ] },
  { label: 'Thiết lập', items: [
    { id: 'settings', icon: 'sliders', label: 'Cài đặt' },
    { id: 'license', icon: 'key', label: 'Bản quyền' },
  ] },
];

const AURA_PRESETS = [
  { label: 'Xanh lục bảo (Mặc định)', color: '#2ebd6b' },
  { label: 'Xanh bạc hà tươi', color: '#38d39f' },
  { label: 'Xanh thiên thanh', color: '#45a5f5' },
  { label: 'Hồng pastel', color: '#f48fb1' },
  { label: 'Vàng champagne', color: '#d4af37' },
];

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(iso) {
  if (!iso) return 'Chưa có';
  try {
    return new Date(iso).toLocaleString('vi-VN');
  } catch {
    return iso;
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

export default function AdminConsole({
  config,
  license,
  frames,
  categories,
  stats,
  syncMeta,
  appVersion,
  onExitAdmin,
  onDataUpdated,
  onLicenseCleared,
  initialTab,
  extraTabs = [],
  externalAdminPin = false,
  onExtraTab,
  onTabLocation,
  accountUrl = '/profile?tab=software',
  onSignOut,
}) {
  const groups = extraTabs.length ? [NAV_GROUPS[0], { label: 'Gói và thanh toán', items: extraTabs }, NAV_GROUPS[1]] : NAV_GROUPS;
  const [activeTab, setActiveTab] = useState(() => groups.some((group) => group.items.some((tab) => tab.id === initialTab)) ? initialTab : 'overview');
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!confirmDialog) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape' && !confirmBusy) setConfirmDialog(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDialog, confirmBusy]);

  // Frames tab state
  const [frameFilter, setFrameFilter] = useState('all'); // all | web | custom
  const [syncing, setSyncing] = useState(false);
  const [editorModal, setEditorModal] = useState({ open: false, frame: null });
  const [newCatName, setNewCatName] = useState('');

  // Gallery tab state
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [localGallery, setLocalGallery] = useState(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [galleryPage, setGalleryPage] = useState(1);
  const [galleryLastPage, setGalleryLastPage] = useState(1);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState('');
  const galleryRequest = useRef(0);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [exportingPhoto, setExportingPhoto] = useState(null);
  const [fullPhotoUrl, setFullPhotoUrl] = useState('');
  useEffect(() => {
    if (!lightboxPhoto || !window.boothApi.previewSavedPhoto) return undefined;
    let active = true;
    let url;
    window.boothApi.previewSavedPhoto(lightboxPhoto.id).then((value) => {
      url = value;
      if (active) setFullPhotoUrl(url);
      else URL.revokeObjectURL(url);
    }).catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
      setFullPhotoUrl('');
    };
  }, [lightboxPhoto]);

  // Settings tab state
  const [shopName, setShopName] = useState(config?.branding?.shopName || 'MYFCam Photo Booth');
  const [wordmark, setWordmark] = useState(config?.branding?.wordmark || 'photobooth');
  const [subtitle, setSubtitle] = useState(config?.branding?.subtitle || '');
  const [auraColor, setAuraColor] = useState(config?.branding?.auraColor || '#2ebd6b');
  const [defaultCountdown, setDefaultCountdown] = useState(
    Number(config?.branding?.defaultCountdown || 3),
  );
  const [kioskAutoReset, setKioskAutoReset] = useState(Boolean(config?.kioskAutoResetEnabled));
  const [kioskIdleSeconds, setKioskIdleSeconds] = useState(Number(config?.kioskIdleSeconds || 75));
  const [apiBaseUrl, setApiBaseUrl] = useState(config?.apiBaseUrl || 'http://localhost:8000/api/v1');
  const [savingSettings, setSavingSettings] = useState(false);

  // PIN change state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [activationKey, setActivationKey] = useState('');
  const [activatingLicense, setActivatingLicense] = useState(false);
  const [activationError, setActivationError] = useState('');
  const [checkingLicense, setCheckingLicense] = useState(false);

  function showToast(text, type = 'success') {
    setToast({ text, type });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }

  async function loadGallery() {
    const request = ++galleryRequest.current;
    setGalleryLoading(true);
    setGalleryError('');
    try {
      const res = await window.boothApi.listSavedPhotos({ dateFilter: selectedDate, page: galleryPage });
      if (request !== galleryRequest.current) return;
      if (galleryPage > res.lastPage) {
        setGalleryPage(res.lastPage);
      } else {
        setGalleryLastPage(res.lastPage);
        setGalleryPhotos(res.photos);
        setLocalGallery(res.localGallery);
      }
    } catch (err) {
      if (request === galleryRequest.current) {
        const message = err?.message?.replace(/^Error invoking remote method 'photos:list': (?:Error: )?/, '');
        setGalleryError(message || 'Không thể tải thư viện ảnh.');
      }
    } finally {
      if (request === galleryRequest.current) setGalleryLoading(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'gallery') {
      void loadGallery();
      const refresh = setInterval(() => {
        if (!document.hidden) void loadGallery();
      }, 4 * 60 * 1000);
      return () => {
        clearInterval(refresh);
        galleryRequest.current += 1;
      };
    }
  }, [activeTab, selectedDate, galleryPage, license?.lastVerifiedAt]);

  const filteredFrames = useMemo(() => {
    if (frameFilter === 'web') return frames.filter((f) => f.source === 'web');
    if (frameFilter === 'custom') return frames.filter((f) => f.source === 'custom');
    return frames;
  }, [frames, frameFilter]);

  const localCategories = config?.localCategories || [];

  async function handleSyncWebNow() {
    setSyncing(true);
    try {
      const res = await window.boothApi.syncWebFrames({ force: false });
      onDataUpdated({
        frames: res.frames,
        categories: res.categories,
        syncMeta: res.syncMeta,
      });
      showToast(res.message, res.ok ? 'success' : 'error');
    } catch (err) {
      showToast(err?.message || 'Lỗi khi đồng bộ khung từ Web.', 'error');
    } finally {
      setSyncing(false);
    }
  }

  async function handleToggleVisibility(frameKey) {
    const res = await window.boothApi.toggleFrameVisibility(frameKey);
    if (res?.ok) {
      onDataUpdated({ frames: res.frames, config: res.config });
    }
  }

  async function handleDuplicateCustom(id) {
    const res = await window.boothApi.duplicateCustomFrame(id);
    if (res?.ok) {
      onDataUpdated({ frames: res.frames });
      showToast('Đã nhân bản khung ảnh.');
    }
  }

  function handleDeleteCustom(frame) {
    setConfirmDialog({
      title: 'Xóa khung riêng',
      question: `Xóa vĩnh viễn khung riêng "${frame.name}"?`,
      note: 'Thao tác này không thể hoàn tác.',
      icon: 'trash',
      confirmLabel: 'Xác nhận xóa',
      pendingLabel: 'Đang xóa…',
      danger: true,
      action: async () => {
        const res = await window.boothApi.deleteCustomFrame(frame.id);
        if (res?.ok) {
          onDataUpdated({ frames: res.frames });
          showToast('Đã xóa khung riêng.');
          return true;
        }
        return false;
      },
    });
  }

  async function handleAddLocalCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      const res = await window.boothApi.saveLocalCategory({ name: newCatName.trim() });
      onDataUpdated({ categories: res.categories, config: res.config });
      setNewCatName('');
      showToast('Đã thêm danh mục khung riêng.');
    } catch (err) {
      showToast(err?.message || 'Không thể thêm danh mục.', 'error');
    }
  }

  async function handleDeleteLocalCategory(cat) {
    try {
      const res = await window.boothApi.deleteLocalCategory(cat.id);
      onDataUpdated({ categories: res.categories, config: res.config });
      showToast(`Đã xóa danh mục "${cat.name}".`);
    } catch (err) {
      showToast(err?.message || 'Không thể xóa danh mục.', 'error');
    }
  }

  function handleDeletePhoto(photo) {
    setConfirmDialog({
      title: 'Xóa ảnh khỏi kho riêng',
      question: `Xóa ảnh ${photo.filename} khỏi kho ảnh riêng?`,
      note: 'Thao tác này xóa vĩnh viễn ảnh và không thể khôi phục.',
      icon: 'trash',
      confirmLabel: 'Xác nhận xóa',
      pendingLabel: 'Đang xóa…',
      danger: true,
      action: async () => {
        try {
          await window.boothApi.deleteSavedPhoto({ id: photo.id });
          if (lightboxPhoto?.id === photo.id) setLightboxPhoto(null);
          await loadGallery();
          showToast('Đã xóa ảnh khỏi kho riêng.');
          return true;
        } catch (err) {
          showToast(err?.message || 'Không thể xóa ảnh.', 'error');
          return false;
        }
      },
    });
  }

  async function handleDownloadPhoto(photo, format) {
    if (exportingPhoto) return;
    setExportingPhoto(photo.id);
    try {
      await window.boothApi.downloadSavedPhoto(photo.id, format);
    } catch (err) {
      showToast(err?.message || 'Không thể mở liên kết tải ảnh.', 'error');
    } finally {
      setExportingPhoto(null);
    }
  }

  async function handlePickFolder(field) {
    const res = await window.boothApi.pickDirectory(field);
    if (!res?.canceled) {
      onDataUpdated({ config: res.config, frames: res.frames || frames });
      showToast('Đã cập nhật đường dẫn thư mục thành công.');
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await window.boothApi.updateSettings({
        apiBaseUrl,
        kioskAutoResetEnabled: kioskAutoReset,
        kioskIdleSeconds,
        branding: {
          shopName,
          wordmark,
          subtitle,
          auraColor,
          defaultCountdown,
        },
      });
      if (res?.ok) {
        onDataUpdated({ config: res.config });
        showToast('Đã lưu cài đặt thương hiệu & Kiosk.');
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleUploadLogo(file) {
    if (!file) return;
    try {
      const logoDataUrl = await readFileAsDataUrl(file);
      const res = await window.boothApi.updateSettings({ branding: { logoDataUrl } });
      if (res?.ok) {
        onDataUpdated({ config: res.config });
        showToast('Đã cập nhật logo cửa hàng.');
      }
    } catch {
      showToast('Không thể tải logo lên.', 'error');
    }
  }

  async function handleRemoveLogo() {
    const res = await window.boothApi.updateSettings({ branding: { removeLogo: true } });
    if (res?.ok) {
      onDataUpdated({ config: res.config });
      showToast('Đã gỡ logo tùy chỉnh.');
    }
  }

  async function handleChangePin(e) {
    e.preventDefault();
    if (newPin !== confirmPin) {
      showToast('Xác nhận mã PIN mới không khớp.', 'error');
      return;
    }
    const res = await window.boothApi.changeAdminPin({ currentPin, newPin });
    if (res?.ok) {
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      showToast(res.message);
    } else {
      showToast(res?.message || 'Đổi mã PIN thất bại.', 'error');
    }
  }

  async function handleActivateLicense(event) {
    event.preventDefault();
    if (activatingLicense || checkingLicense) return;
    const key = activationKey.trim();
    if (!key) {
      setActivationError('Vui lòng nhập mã kích hoạt.');
      return;
    }

    setActivatingLicense(true);
    setActivationError('');
    try {
      const result = await window.boothApi.verifyLicense({ key, apiBaseUrl: apiBaseUrl.trim() });
      if (!result?.ok) {
        setActivationError(result?.message || 'Không thể kích hoạt mã bản quyền.');
        return;
      }

      onDataUpdated(result);
      setActivationKey('');
      if (result.config?.apiBaseUrl) setApiBaseUrl(result.config.apiBaseUrl);
      setGalleryPage(1);
      showToast('Đã kích hoạt mã bản quyền trên thiết bị này.');
    } catch {
      setActivationError('Không thể xác thực bản quyền. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setActivatingLicense(false);
    }
  }

  async function handleRecheckLicense() {
    if (activatingLicense || checkingLicense) return;
    setCheckingLicense(true);
    try {
      // Save apiBaseUrl first if modified
      if (apiBaseUrl !== config?.apiBaseUrl) {
        const cfgRes = await window.boothApi.updateSettings({ apiBaseUrl });
        if (cfgRes?.ok) onDataUpdated({ config: cfgRes.config });
      }
      const res = await window.boothApi.recheckLicense();
      onDataUpdated({ license: res.license });
      showToast(res.message, res.ok ? 'success' : 'error');
    } catch {
      showToast('Không thể kiểm tra bản quyền. Vui lòng thử lại.', 'error');
    } finally {
      setCheckingLicense(false);
    }
  }

  function handleClearLicense() {
    setConfirmDialog({
      title: 'Gỡ mã bản quyền',
      question: 'Bạn muốn gỡ mã bản quyền khỏi thiết bị này?',
      note: 'Thiết bị sẽ cần kích hoạt lại bằng mã bản quyền hợp lệ để tiếp tục sử dụng.',
      icon: 'key',
      confirmLabel: 'Xác nhận gỡ',
      pendingLabel: 'Đang gỡ…',
      danger: true,
      action: async () => {
        const res = await window.boothApi.clearLicense();
        if (res?.ok) {
          onLicenseCleared(res.license);
          return true;
        }
        return false;
      },
    });
  }

  const webCount = frames.filter((f) => f.source === 'web').length;
  const customCount = frames.filter((f) => f.source === 'custom').length;

  return (
    <div className={`admin-dashboard${onExtraTab ? ' booth-admin' : ''}`}>
      {onExtraTab && <div className="booth-admin-mobile">
        <strong>MYFCam Booth</strong>
        <button type="button" className="dash-button secondary" aria-expanded={navigationOpen}
          aria-controls="booth-admin-navigation" onClick={() => setNavigationOpen((open) => !open)}>
          <SvgIcon name={navigationOpen ? 'x' : 'sliders'} size={16} />
          {navigationOpen ? 'Đóng menu' : 'Menu quản trị'}
        </button>
      </div>}
      <aside id={onExtraTab ? 'booth-admin-navigation' : undefined}
        className={`dash-sidebar${navigationOpen ? ' is-open' : ''}`}>
        <div className="dash-brand">
          <div className="dash-brand-mark"><SvgIcon name="camera" size={19} /></div>
          <div>
            <strong>MYFCam Booth</strong>
            <span>{onExtraTab ? 'Quản trị Photo Booth' : `Quản trị tại máy${appVersion ? ` · v${appVersion}` : ''}`}</span>
          </div>
        </div>

        <nav className="dash-nav" aria-label="Quản trị Photo Booth">
          {groups.map((group) => (
            <div className="dash-nav-group" key={group.label}>
              <span className="dash-nav-label">{group.label}</span>
              {group.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`dash-nav-item ${activeTab === item.id ? 'active' : ''}`}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setNavigationOpen(false);
                    if (onTabLocation) window.history.replaceState(null, '', onTabLocation(item.id));
                  }}
                >
                  <SvgIcon name={item.icon} size={17} />
                  <span>{item.label}</span>
                  {item.id === 'frames' && <small className="dash-nav-count">{frames.length}</small>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="dash-sidebar-foot">
          <button type="button" className="dash-button primary dash-full" onClick={onExitAdmin}>
            <SvgIcon name="arrow-left" size={16} />
            <span>Quay lại Kiosk chụp</span>
          </button>
          {onSignOut ? <button type="button" className="dash-button secondary dash-full" onClick={onSignOut}>Đăng xuất</button>
            : <small className="dash-shortcut-note">Mở lại nhanh: Ctrl + Shift + A</small>}
        </div>
      </aside>

      <main className="dash-main">
        {extraTabs.some((tab) => tab.id === activeTab) && onExtraTab?.(activeTab)}
        {toast && (
          <div className={`dash-toast ${toast.type}`} role="status">
            {toast.text}
          </div>
        )}

        {/* TAB 1: OVERVIEW & LOCAL STATS */}
        {activeTab === 'overview' && (
          <div className="dash-content">
            <div className="dash-page-header">
              <div>
                <h1>Tổng quan Photo Booth</h1>
                <p className="dash-muted">
                  Theo dõi lượt lưu từ máy này và khung ảnh được khách chọn.
                </p>
              </div>
              <button
                type="button"
                className="dash-button primary"
                onClick={() => setActiveTab('gallery')}
              >
                <SvgIcon name="folder" size={16} /> Mở kho ảnh
              </button>
            </div>

            <div className="dash-quick-actions" aria-label="Thao tác nhanh">
              <button type="button" className="dash-button secondary" onClick={() => setActiveTab('frames')}>
                <SvgIcon name="image" size={16} /> Quản lý khung ảnh
              </button>
              <button type="button" className="dash-button secondary" onClick={() => setActiveTab('settings')}>
                <SvgIcon name="sliders" size={16} /> Cài đặt kiosk
              </button>
              <button type="button" className="dash-button secondary" onClick={() => setActiveTab('license')}>
                <SvgIcon name="key" size={16} /> Quản lý bản quyền
              </button>
            </div>

            <div className="dash-kpi-grid">
              <div className="dash-kpi">
                <span>Ảnh ghép hôm nay</span>
                <strong>{stats?.todayCount || 0}</strong>
              </div>
              <div className="dash-kpi">
                <span>Ảnh ghép tháng này</span>
                <strong>{stats?.monthCount || 0}</strong>
              </div>
              <div className="dash-kpi">
                <span>Tổng lượt chụp</span>
                <strong>{stats?.totalPhotos || 0}</strong>
              </div>
            </div>

            <div className="dash-two-col">
              <section className="dash-panel">
                <h3>Top khung ảnh được khách chọn nhiều</h3>
                {!stats?.topFrames?.length ? (
                  <p className="dash-muted">Chưa có dữ liệu chụp tại máy.</p>
                ) : (
                  <div className="dash-rank-list">
                    {stats.topFrames.map((item, idx) => (
                      <div key={item.frameKey} className="dash-rank-row">
                        <span className="dash-rank-num">#{idx + 1}</span>
                        <div className="dash-rank-name">
                          <strong>{item.name}</strong>
                          <small>{item.source === 'custom' ? 'Khung riêng' : 'Khung Web'}</small>
                        </div>
                        <span className="dash-badge gold">{item.count} lượt</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="dash-panel">
                <h3>Trạng thái hệ thống tại máy</h3>
                <div className="dash-info-list">
                  <div>
                    <span>Bản quyền:</span>
                    <strong className={license?.valid ? 'dash-text-green' : 'dash-text-red'}>
                      {license?.valid
                        ? license.lastVerifyMode === 'offline-cache'
                          ? 'Hợp lệ (Đang chạy Offline)'
                          : 'Đang hoạt động'
                        : 'Chưa kích hoạt'}
                    </strong>
                  </div>
                  <div>
                    <span>Kho khung hiện có:</span>
                    <strong>
                      {frames.length} khung ({webCount} từ Web · {customCount} khung riêng)
                    </strong>
                  </div>
                  <div>
                    <span>Đồng bộ Web lần cuối:</span>
                    <strong>{formatDateTime(syncMeta?.lastSyncedAt)}</strong>
                  </div>
                  {localGallery !== null && (
                    <div>
                      <span>Kho ảnh ghép</span>
                      <strong>{localGallery ? 'Kho thử trên máy' : 'Cloudflare R2'}</strong>
                    </div>
                  )}
                  <div>
                    <span>Thư mục khung riêng:</span>
                    <code>{config?.customFramesDir}</code>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: FRAMES (WEB SYNC + CUSTOM FRAME EDITOR) */}
        {activeTab === 'frames' && (
          <div className="dash-content">
            <div className="dash-page-header">
              <div>
                <h1>Quản lý khung ảnh (Web & Khung riêng)</h1>
                <p className="dash-muted">
                  Lần đồng bộ Web gần nhất: <strong>{formatDateTime(syncMeta?.lastSyncedAt)}</strong>
                </p>
              </div>
              <div className="dash-header-actions">
                <button
                  type="button"
                  className="dash-button secondary"
                  disabled={syncing}
                  onClick={handleSyncWebNow}
                >
                  <SvgIcon name="cloud" size={16} />{' '}
                  {syncing ? 'Đang đồng bộ...' : 'Đồng bộ khung từ Web ngay'}
                </button>
                <button
                  type="button"
                  className="dash-button primary"
                  onClick={() => setEditorModal({ open: true, frame: null })}
                >
                  <SvgIcon name="plus" size={16} /> Tải lên khung riêng
                </button>
              </div>
            </div>

            {syncMeta?.lastError && (
              <div className="pbe-warning-box">
                <SvgIcon name="alert" size={16} />
                <span>{syncMeta.lastError}</span>
              </div>
            )}

            <div className="dash-toolbar-row">
              <div className="dash-pill-group">
                <button
                  type="button"
                  className={`dash-tab-btn ${frameFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setFrameFilter('all')}
                >
                  Tất cả ({frames.length})
                </button>
                <button
                  type="button"
                  className={`dash-tab-btn ${frameFilter === 'web' ? 'active' : ''}`}
                  onClick={() => setFrameFilter('web')}
                >
                  Khung từ Web ({webCount})
                </button>
                <button
                  type="button"
                  className={`dash-tab-btn ${frameFilter === 'custom' ? 'active' : ''}`}
                  onClick={() => setFrameFilter('custom')}
                >
                  Khung riêng ({customCount})
                </button>
              </div>

              <button
                type="button"
                className="dash-button secondary"
                onClick={() => window.boothApi.openFolder('customFramesDir')}
              >
                <SvgIcon name="folder" size={15} /> Mở thư mục khung riêng
              </button>
            </div>

            <div className="dash-frame-grid">
              {filteredFrames.length === 0 ? (
                <div className="dash-panel">
                  <p className="dash-muted">
                    Chưa có khung nào trong mục này. Hãy bấm &ldquo;Đồng bộ khung từ Web ngay&rdquo;
                    hoặc &ldquo;Tải lên khung riêng&rdquo;.
                  </p>
                </div>
              ) : (
                filteredFrames.map((frame) => (
                  <div
                    key={frame.frameKey}
                    className={`dash-frame-card ${frame.visible ? '' : 'is-hidden'}`}
                  >
                    <div className="dash-frame-thumb">
                      <img src={frame.thumbnail_url || frame.frame_url} alt={frame.name} />
                      <span className={`dash-source-pill ${frame.source}`}>
                        {frame.source === 'custom' ? 'Khung riêng' : 'Từ Web'}
                      </span>
                    </div>
                    <div className="dash-frame-info">
                      <strong>{frame.name}</strong>
                      <small>
                        {frame.canvas_width}×{frame.canvas_height} · {getRequiredPhotoCount(frame)}{' '}
                        ảnh
                      </small>
                      <small>{frame.category?.name || 'Chưa phân loại'}</small>
                    </div>
                    <div className="dash-frame-actions">
                      <button
                        type="button"
                        className={`dash-button ${frame.visible ? 'secondary' : 'primary'}`}
                        onClick={() => handleToggleVisibility(frame.frameKey)}
                        title={frame.visible ? 'Ẩn khỏi màn hình chụp' : 'Hiển thị lại'}
                      >
                        <SvgIcon name={frame.visible ? 'eye' : 'eye-off'} size={14} />{' '}
                        {frame.visible ? 'Đang hiện' : 'Đang ẩn'}
                      </button>

                      {frame.source === 'custom' && (
                        <>
                          <button
                            type="button"
                            className="dash-button secondary"
                            onClick={() => setEditorModal({ open: true, frame })}
                            title="Sửa tọa độ ô ảnh"
                          >
                            <SvgIcon name="edit" size={14} />
                          </button>
                          <button
                            type="button"
                            className="dash-button secondary"
                            onClick={() => handleDuplicateCustom(frame.id)}
                            title="Nhân bản"
                          >
                            <SvgIcon name="copy" size={14} />
                          </button>
                          <button
                            type="button"
                            className="dash-button danger"
                            onClick={() => handleDeleteCustom(frame)}
                            title="Xóa khung"
                          >
                            <SvgIcon name="trash" size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Local Categories Manager */}
            <section className="dash-panel" style={{ marginTop: 20 }}>
              <h3>Danh mục khung riêng tại máy</h3>
              <form onSubmit={handleAddLocalCategory} className="dash-inline-form">
                <input
                  type="text"
                  placeholder="Tên danh mục mới (VD: Đám cưới, Sinh nhật, Sự kiện công ty...)"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <button type="submit" className="dash-button primary">
                  <SvgIcon name="plus" size={15} /> Thêm danh mục
                </button>
              </form>
              <div className="dash-cat-chips">
                {localCategories.map((cat) => (
                  <span key={cat.id} className="dash-cat-chip">
                    <span>{cat.name}</span>
                    {cat.id !== 'local-custom' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLocalCategory(cat)}
                        aria-label={`Xóa ${cat.name}`}
                      >
                        <SvgIcon name="x" size={13} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: CLOUD PHOTO GALLERY */}
        {activeTab === 'gallery' && (
          <div className="dash-content">
            <div className="dash-page-header">
              <div>
                <h1>{localGallery ? 'Kho ảnh thử trên máy' : 'Kho ảnh riêng'}</h1>
                <p className="dash-muted">
                  {localGallery ? 'Xem và tải ảnh thử đã lưu trên máy này.' : 'Xem và tải ảnh đã lưu theo tài khoản mua bản quyền.'}
                </p>
              </div>
              <div className="dash-header-actions">
                <button
                  type="button"
                  className="dash-button secondary"
                  onClick={() => setActiveTab('license')}
                >
                  <SvgIcon name="key" size={15} /> Nhập mã kích hoạt
                </button>
                <button
                  type="button"
                  className="dash-button secondary"
                  onClick={() => loadGallery()}
                  disabled={galleryLoading}
                >
                  <SvgIcon name="refresh" size={15} /> Tải lại
                </button>
              </div>
            </div>

            <div className="dash-gallery-toolbar">
              <label className="dash-field">
                <span>Ngày lưu</span>
                <input type="date" value={selectedDate} onChange={(event) => {
                  setSelectedDate(event.target.value);
                  setGalleryPage(1);
                }} />
              </label>
              {selectedDate && <button type="button" className="dash-button secondary" onClick={() => {
                setSelectedDate('');
                setGalleryPage(1);
              }}>Tất cả các ngày</button>}
            </div>

            {galleryLoading ? (
              <p className="dash-muted">Đang tải danh sách ảnh...</p>
            ) : galleryError ? (
              <p className="dash-text-red" role="alert">{galleryError}</p>
            ) : galleryPhotos.length === 0 ? (
              <div className="dash-panel">
                <p className="dash-muted">Chưa có ảnh ghép nào trong khoảng thời gian này.</p>
              </div>
            ) : (
              <div className="dash-gallery-grid">
                {galleryPhotos.map((photo) => (
                  <div key={photo.id} className="dash-photo-card">
                    <button
                      type="button"
                      className="dash-photo-thumb"
                      onClick={() => setLightboxPhoto(photo)}
                    >
                      <img src={photo.assetUrl} alt={photo.filename} loading="lazy" decoding="async" />
                    </button>
                    <div className="dash-photo-meta">
                      <strong>{photo.dateFolder}</strong>
                      <small>
                        {photo.filename} · {formatBytes(photo.size)}
                      </small>
                    </div>
                    <div className="dash-photo-actions">
                      <button
                        type="button"
                        className="dash-button secondary"
                        onClick={() => setLightboxPhoto(photo)}
                      >
                        <SvgIcon name="eye" size={14} /> Xem
                      </button>
                      <button type="button" className="dash-button secondary" disabled={Boolean(exportingPhoto)}
                        onClick={() => handleDownloadPhoto(photo, 'png')}>Tải PNG</button>
                      <button type="button" className="dash-button secondary" disabled={Boolean(exportingPhoto)}
                        onClick={() => handleDownloadPhoto(photo, 'jpeg')}>Tải JPEG</button>
                      {exportingPhoto === photo.id && <span role="status">Đang chuẩn bị ảnh…</span>}
                      <button
                        type="button"
                        className="dash-button danger"
                        onClick={() => handleDeletePhoto(photo)}
                      >
                        <SvgIcon name="trash" size={14} /> Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!galleryLoading && !galleryError && galleryLastPage > 1 && (
              <div className="dash-header-actions">
                <button type="button" className="dash-button secondary" disabled={galleryPage <= 1} onClick={() => setGalleryPage(galleryPage - 1)}>Trang trước</button>
                <span>Trang {galleryPage} / {galleryLastPage}</span>
                <button type="button" className="dash-button secondary" disabled={galleryPage >= galleryLastPage} onClick={() => setGalleryPage(galleryPage + 1)}>Trang sau</button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SETTINGS, FOLDERS, BRANDING & PIN */}
        {activeTab === 'settings' && (
          <div className="dash-content">
            <div className="dash-page-header">
              <div>
                <h1>Cài đặt, Thư mục & Thương hiệu</h1>
                <p className="dash-muted">
                  Tùy chỉnh nơi lưu khung riêng, thương hiệu và mã PIN.
                </p>
              </div>
            </div>

            {/* Directories */}
            <section className="dash-panel" style={{ marginBottom: 18 }}>
              <h3>Thư mục lưu trữ riêng trên máy tính</h3>
              <div className="dash-folder-list">
                <div className="dash-folder-row">
                  <div>
                    <strong>Thư mục lưu khung riêng (PNG + tọa độ)</strong>
                    <code>{config?.customFramesDir}</code>
                  </div>
                  <div className="dash-header-actions">
                    <button
                      type="button"
                      className="dash-button secondary"
                      onClick={() => handlePickFolder('customFramesDir')}
                    >
                      Đổi thư mục...
                    </button>
                    <button
                      type="button"
                      className="dash-button secondary"
                      onClick={() => window.boothApi.openFolder('customFramesDir')}
                    >
                      Mở Explorer
                    </button>
                  </div>
                </div>

                <div className="dash-folder-row">
                  <div>
                    <strong>Thư mục ảnh cũ trên máy</strong>
                    <code>{config?.savedPhotosDir}</code>
                  </div>
                  <div className="dash-header-actions">
                    <button
                      type="button"
                      className="dash-button secondary"
                      onClick={() => window.boothApi.openFolder('savedPhotosDir')}
                    >
                      Mở Explorer
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Branding + Kiosk */}
            <form onSubmit={handleSaveSettings} className="dash-panel" style={{ marginBottom: 18 }}>
              <h3>Thương hiệu cửa hàng & Giao diện Kiosk</h3>
              <div className="dash-form-row">
                <label className="dash-field">
                  <span>Tên tiệm / Thương hiệu</span>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                  />
                </label>
                <label className="dash-field">
                  <span>Tiêu đề lớn màn hình Chào</span>
                  <input
                    type="text"
                    value={wordmark}
                    onChange={(e) => setWordmark(e.target.value)}
                  />
                </label>
                <label className="dash-field">
                  <span>Đếm ngược mặc định</span>
                  <select
                    value={defaultCountdown}
                    onChange={(e) => setDefaultCountdown(Number(e.target.value))}
                  >
                    <option value={3}>3 giây</option>
                    <option value={5}>5 giây</option>
                    <option value={10}>10 giây</option>
                  </select>
                </label>
              </div>

              <label className="dash-field" style={{ marginTop: 12 }}>
                <span>Dòng mô tả màn hình Chào</span>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </label>

              {/* Aura color (Green -> White default!) */}
              <div className="dash-aura-picker">
                <span>Màu nền lan tỏa ra trắng (mặc định xanh lục bảo → trắng):</span>
                <div className="dash-swatch-row">
                  <input
                    type="color"
                    value={auraColor}
                    onChange={(e) => setAuraColor(e.target.value)}
                    aria-label="Chọn màu nền lan tỏa"
                  />
                  <code>{auraColor}</code>
                  {AURA_PRESETS.map((p) => (
                    <button
                      key={p.color}
                      type="button"
                      className={`dash-swatch-btn ${auraColor.toLowerCase() === p.color ? 'active' : ''}`}
                      onClick={() => setAuraColor(p.color)}
                      title={p.label}
                    >
                      <span style={{ background: p.color }} />
                      <small>{p.label}</small>
                    </button>
                  ))}
                </div>
              </div>

              {/* Logo upload */}
              <div className="dash-logo-row">
                <div>
                  <strong>Logo cửa hàng (hiển thị trên màn hình Chào)</strong>
                  {config?.branding?.logoUrl ? (
                    <div className="dash-logo-preview">
                      <img src={config.branding.logoUrl} alt="Logo hiện tại" />
                      <button
                        type="button"
                        className="dash-button danger"
                        onClick={handleRemoveLogo}
                      >
                        Gỡ logo
                      </button>
                    </div>
                  ) : (
                    <p className="dash-muted">Chưa tải logo riêng (đang dùng tên cửa hàng dạng chữ).</p>
                  )}
                </div>
                <FileUpload label="Ảnh logo" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  formats="JPG, PNG hoặc WebP" limitMb={12} allowRemove={false}
                  icon={<SvgIcon name="upload" size={16} />} onSelect={handleUploadLogo} />
              </div>

              {/* Kiosk auto-reset */}
              <div className="dash-kiosk-row">
                <label className="dash-check-inline">
                  <input
                    type="checkbox"
                    checked={kioskAutoReset}
                    onChange={(e) => setKioskAutoReset(e.target.checked)}
                  />
                  <span>Tự động quay về màn hình Chào khi không có khách thao tác (Kiosk Auto-Reset)</span>
                </label>
                {kioskAutoReset && (
                  <label className="dash-field" style={{ maxWidth: 220 }}>
                    <span>Số giây chờ (15–600s)</span>
                    <input
                      type="number"
                      min={15}
                      max={600}
                      value={kioskIdleSeconds}
                      onChange={(e) => setKioskIdleSeconds(Number(e.target.value))}
                    />
                  </label>
                )}
              </div>

              <div style={{ marginTop: 16 }}>
                <button type="submit" className="dash-button primary" disabled={savingSettings}>
                  <SvgIcon name="check" size={16} />{' '}
                  {savingSettings ? 'Đang lưu...' : 'Lưu cài đặt thương hiệu & Kiosk'}
                </button>
              </div>
            </form>

            {/* Change Admin PIN */}
            {externalAdminPin ? <section className="dash-panel">
              <h3>PIN quản trị</h3>
              {onExtraTab ? <a className="dash-button secondary" href={accountUrl}>Đổi PIN trong tài khoản MYFCam</a>
                : <p className="dash-muted">Đổi PIN trong mục Phần mềm của tôi trên web MYFCam.</p>}
            </section> : <form onSubmit={handleChangePin} className="dash-panel">
              <h3>Đổi mã PIN truy cập trang Quản trị</h3>
              <p className="dash-muted" style={{ marginBottom: 12 }}>
                Mã PIN mặc định ban đầu là <code>1234</code>. Hãy đổi sang mã riêng của bạn (4–6 chữ số).
              </p>
              <div className="dash-form-row dash-pin-fields">
                <PinCodeInput label="Mã PIN hiện tại" length={6} minLength={4} value={currentPin} onChange={setCurrentPin} />
                <PinCodeInput label="Mã PIN mới (4–6 số)" length={6} minLength={4} value={newPin} onChange={setNewPin} />
                <PinCodeInput label="Nhập lại mã PIN mới" length={6} minLength={4} value={confirmPin} onChange={setConfirmPin} />
              </div>
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="dash-button secondary dash-pin-save">
                  Cập nhật mã PIN
                </button>
              </div>
            </form>}
          </div>
        )}

        {/* TAB 5: LICENSE */}
        {activeTab === 'license' && (
          <div className="dash-content">
            <div className="dash-page-header">
              <div>
                <h1>Quản lý bản quyền (License)</h1>
                <p className="dash-muted">
                  Kiểm tra hạn sử dụng bản quyền MYFCam hoặc đổi sang mã kích hoạt khác.
                </p>
              </div>
            </div>

            <section className="dash-panel">
              <h3>Nhập mã kích hoạt</h3>
              <p className="dash-muted">Dán mã bạn lấy trong Hồ sơ trên website MYFCam.</p>
              <form className="dash-license-form" onSubmit={handleActivateLicense}>
                <label className="dash-field">
                  <span>Mã kích hoạt</span>
                  <input
                    type="password"
                    placeholder="MFC-…"
                    value={activationKey}
                    onChange={(event) => {
                      setActivationKey(event.target.value);
                      setActivationError('');
                    }}
                    aria-invalid={Boolean(activationError)}
                    aria-describedby={activationError ? 'dash-activation-error' : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={activatingLicense}
                    required
                  />
                </label>
                <label className="dash-field">
                  <span>Địa chỉ máy chủ MYFCam API</span>
                  <input
                    type="url"
                    value={apiBaseUrl}
                    onChange={(event) => setApiBaseUrl(event.target.value)}
                    disabled={activatingLicense || checkingLicense}
                    required
                  />
                </label>
                {activationError && (
                  <p id="dash-activation-error" className="dash-text-red" role="alert">
                    {activationError}
                  </p>
                )}
                <div className="dash-header-actions">
                  <button
                    type="submit"
                    className="dash-button primary"
                    disabled={activatingLicense || checkingLicense}
                  >
                    <SvgIcon name="key" size={16} />
                    {activatingLicense ? 'Đang xác thực…' : 'Kích hoạt bản quyền'}
                  </button>
                </div>
              </form>
            </section>

            <section className="dash-panel">
              <h3>Bản quyền trên thiết bị</h3>
              <div className="dash-info-list">
                <div>
                  <span>Trạng thái:</span>
                  <strong className={license?.valid ? 'dash-text-green' : 'dash-text-red'}>
                    {license?.valid
                      ? license.lastVerifyMode === 'offline-cache'
                        ? 'Hợp lệ (Offline Cache)'
                        : 'Đang hoạt động (Đã xác thực Online)'
                      : 'Chưa hợp lệ / Hết hạn'}
                  </strong>
                </div>
                <div>
                  <span>Mã bản quyền:</span>
                  <code>{license?.keyPreview || '—'}</code>
                </div>
                <div>
                  <span>Ngày hết hạn:</span>
                  <strong>
                    {license?.expiresAt ? formatDateTime(license.expiresAt) : 'Vĩnh viễn / Không giới hạn'}
                  </strong>
                </div>
                <div>
                  <span>Mã thiết bị (Device ID):</span>
                  <code>{license?.deviceId || '—'}</code>
                </div>
                <div>
                  <span>Lần kiểm tra gần nhất:</span>
                  <strong>{formatDateTime(license?.lastVerifiedAt)}</strong>
                </div>
              </div>

              <div className="dash-header-actions" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="dash-button primary"
                  disabled={checkingLicense || activatingLicense}
                  onClick={handleRecheckLicense}
                >
                  <SvgIcon name="refresh" size={16} />{' '}
                  {checkingLicense ? 'Đang kiểm tra...' : 'Kiểm tra lại bản quyền ngay'}
                </button>
                <button
                  type="button"
                  className="dash-button danger"
                  disabled={checkingLicense || activatingLicense}
                  onClick={handleClearLicense}
                >
                  <SvgIcon name="key" size={16} /> Gỡ bản quyền
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Custom Frame Visual Editor Modal */}
      {editorModal.open && (
        <Suspense fallback={<div className="dash-toast" role="status">Đang mở trình sửa khung…</div>}>
          <CustomFrameModal
          editingFrame={editorModal.frame}
          localCategories={localCategories}
          onClose={() => setEditorModal({ open: false, frame: null })}
          onSaved={(res) => {
            onDataUpdated({ frames: res.frames });
            setEditorModal({ open: false, frame: null });
            showToast('Đã lưu khung riêng vào máy tính!');
          }}
          />
        </Suspense>
      )}

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="dash-dialog-backdrop"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="dash-dialog dash-lightbox" onClick={(e) => e.stopPropagation()}>
            <div className="dash-dialog-head">
              <strong>
                {lightboxPhoto.dateFolder} / {lightboxPhoto.filename}
              </strong>
              <button
                type="button"
                className="dash-button secondary"
                onClick={() => setLightboxPhoto(null)}
              >
                <SvgIcon name="x" size={16} /> Đóng
              </button>
            </div>
            <div className="dash-lightbox-body">
              <img src={fullPhotoUrl || lightboxPhoto.assetUrl} alt={lightboxPhoto.filename} />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmDialog && (
        <div
          className="dash-dialog-backdrop"
          onClick={() => {
            if (!confirmBusy) setConfirmDialog(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="dash-confirm-modal-title"
        >
          <div className="dash-dialog dash-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dash-dialog-head">
              <h3 id="dash-confirm-modal-title">{confirmDialog.title}</h3>
              <button
                type="button"
                className="dash-button secondary"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
              >
                <SvgIcon name="x" size={16} /> Đóng
              </button>
            </div>
            <div className="dash-confirm-modal-body">
              <div className={`dash-confirm-modal-symbol${confirmDialog.danger ? ' is-danger' : ''}`}>
                <SvgIcon name={confirmDialog.icon || 'alert'} size={22} />
              </div>
              <h4>{confirmDialog.question}</h4>
              {confirmDialog.note && <p>{confirmDialog.note}</p>}
              <div className="dash-dialog-foot dash-confirm-modal-foot">
                <button
                  type="button"
                  className="dash-button secondary"
                  disabled={confirmBusy}
                  onClick={() => setConfirmDialog(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className={`dash-button ${confirmDialog.danger ? 'danger' : 'primary'}`}
                  disabled={confirmBusy}
                  onClick={async () => {
                    if (confirmBusy) return;
                    setConfirmBusy(true);
                    try {
                      if ((await confirmDialog.action()) !== false) setConfirmDialog(null);
                    } finally {
                      setConfirmBusy(false);
                    }
                  }}
                >
                  {confirmBusy ? confirmDialog.pendingLabel || 'Đang xử lý…' : confirmDialog.confirmLabel || 'Xác nhận'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
