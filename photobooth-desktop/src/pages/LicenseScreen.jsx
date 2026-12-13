import { useState } from 'react';
import SvgIcon from '../components/SvgIcon';

export default function LicenseScreen({ license, config, onActivated }) {
  const [key, setKey] = useState('');
  const [apiBaseUrl, setApiBaseUrl] = useState(config?.apiBaseUrl || 'http://localhost:8000/api/v1');
  const [showServer, setShowServer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(license?.expired ? 'Bản quyền trên thiết bị này đã hết hạn. Vui lòng nhập mã mới.' : '');

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) {
      setError('Vui lòng nhập mã bản quyền (License Key) của bạn.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await window.boothApi.verifyLicense({
        key: trimmed,
        apiBaseUrl: apiBaseUrl.trim(),
      });
      if (res?.ok) {
        onActivated(res);
      } else {
        setError(res?.message || 'Kích hoạt bản quyền thất bại.');
      }
    } catch (err) {
      setError(err?.message || 'Không thể kết nối để xác thực bản quyền.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-stage pb-license-stage">
      <div className="pb-aura-layer" aria-hidden="true" />
      <div className="pb-license-card">
        <div className="pb-license-badge">
          <SvgIcon name="key" size={20} />
          <span>MYFCam Photo Booth · Windows</span>
        </div>

        <h1>Kích hoạt bản quyền phần mềm</h1>
        <p className="pb-license-lead">
          Nhập mã bản quyền bạn nhận được sau khi mua phần mềm trên website MYFCam. Sau khi kích hoạt,
          phần mềm có thể hoạt động cả khi không có kết nối mạng.
        </p>

        <form onSubmit={handleSubmit} className="pb-license-form">
          <label className="pb-field">
            <span>Mã bản quyền (License Key)</span>
            <input
              type="text"
              placeholder="MFC-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              autoFocus
              spellCheck={false}
            />
          </label>

          <button
            type="button"
            className="pb-text-toggle"
            onClick={() => setShowServer((v) => !v)}
          >
            <SvgIcon name="sliders" size={14} />
            <span>{showServer ? 'Ẩn cấu hình máy chủ' : 'Cấu hình địa chỉ máy chủ MYFCam'}</span>
          </button>

          {showServer && (
            <label className="pb-field">
              <span>API Server URL</span>
              <input
                type="url"
                value={apiBaseUrl}
                onChange={(e) => setApiBaseUrl(e.target.value)}
                placeholder="http://localhost:8000/api/v1"
              />
            </label>
          )}

          {error && (
            <div className="pb-alert-error" role="alert">
              <SvgIcon name="alert" size={17} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="pb-btn pb-btn-primary pb-btn-lg" disabled={busy}>
            {busy ? 'Đang xác thực & đồng bộ khung...' : 'Kích hoạt phần mềm'}
          </button>
        </form>

        <div className="pb-license-meta">
          <span>
            Mã thiết bị: <code>{license?.deviceId || '—'}</code>
          </span>
          <span>Mở Quản trị sau khi kích hoạt: Ctrl + Shift + A</span>
        </div>
      </div>
    </div>
  );
}
