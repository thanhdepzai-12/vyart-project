import { useState } from 'react';
import { Link } from 'react-router-dom';
import Pagination from '../components/Pagination';
import SoftwareReleases from '../components/SoftwareReleases';
import { Empty, ErrorMessage, Loader } from '../components/UI';
import useApiResource from '../hooks/useApiResource';
import { apiRequest } from '../services/apiClient';
import { useShop } from '../state/ShopContext';
import { desktopAdminProfile } from '../photobooth/desktopServer';

const softwareProfile = '/profile?tab=software#software-licenses';

export default function Download() {
  const [page, setPage] = useState(1);
  const [accessKey, setAccessKey] = useState('');
  const [showingKey, setShowingKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const { toast } = useShop();
  const releases = useApiResource(`/downloads/software?page=${page}`, { keepPreviousData: true });
  const licenses = useApiResource('/licenses');
  const license = licenses.data?.find((item) => item.desktop && item.active);

  async function toggleKey() {
    if (showingKey) {
      setShowingKey(false);
      setAccessKey('');
      return;
    }
    setBusy(true);
    try {
      const { data } = await apiRequest(`/licenses/${license.id}/desktop-credentials`, { method: 'POST' });
      setAccessKey(data.key || '');
      setShowingKey(true);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(accessKey);
      toast('Đã sao chép access key.', 'success');
    } catch {
      toast('Hãy chọn và sao chép mã đang hiển thị.', 'error');
    }
  }

  return (
    <div className="mfc-sw-page mfc-sw-download">
      <div className="container mfc-sw-container">
        <header className="mfc-sw-hero-head">
          <h1 className="mfc-sw-hero-title">Tải Photo Booth Desktop</h1>
          <p className="mfc-sw-hero-subtitle">Bạn cần access key để kích hoạt Photo Booth trước khi sử dụng.</p>
        </header>

        <ol className="mfc-sw-download-steps">
          <li className="mfc-sw-panel-block">
            <h2>1. Nhận quyền sử dụng</h2>
            {licenses.loading ? <Loader /> : licenses.error ? <ErrorMessage error={licenses.error} /> : license ? (
              <p role="status">Gói {license.plan} đang hoạt động.</p>
            ) : (
              <>
                <p>Chọn gói Miễn phí để nhận mã ngay. Gói trả phí cấp mã sau khi thanh toán được xác nhận.</p>
                <Link className="btn btn-outline" to="/software">Xem các gói phần mềm</Link>
              </>
            )}
          </li>
          <li className="mfc-sw-panel-block">
            <h2>2. Kích hoạt tài khoản Photo Booth</h2>
            <p>Dùng access key <code>MFC-…</code> để kết nối tài khoản MYFCam với trang quản trị Photo Booth.</p>
            <div className="mfc-sw-download-actions">
              {license && (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={busy}
                  aria-expanded={showingKey}
                  aria-controls="download-access-key"
                  onClick={() => void toggleKey()}
                >
                  {showingKey ? 'Ẩn access key' : 'Xem access key'}
                </button>
              )}
              <Link className="btn btn-outline" to={softwareProfile}>Mã bản quyền và PIN</Link>
              {(showingKey || license?.key_issued) && (
                <Link className="btn btn-gold" to={desktopAdminProfile}>Quản trị Photo Booth</Link>
              )}
            </div>
            <div id="download-access-key" aria-live="polite">
              {showingKey && (accessKey ? (
                <div className="mfc-sw-download-key">
                  <code>{accessKey}</code>
                  <button type="button" className="btn btn-outline" onClick={() => void copyKey()}>Sao chép mã</button>
                </div>
              ) : <p>Mã đã được cấp trước đây. Dùng mã bạn đã lưu để kích hoạt.</p>)}
            </div>
          </li>
          <li className="mfc-sw-panel-block">
            <h2>3. Cài đặt và ghép nối máy chụp</h2>
            <p>Sau khi cài bản v4, mở mục Máy chụp trong trang quản trị Photo Booth để lấy access token riêng của máy <code>MFC-DEVICE-…</code> và mã ghép nối 6 số. Nhập lần lượt hai mã vào ứng dụng Windows.</p>
          </li>
        </ol>

        {releases.loading ? (
          <Loader />
        ) : releases.error ? (
          <ErrorMessage error={releases.error} />
        ) : releases.data?.length ? (
          <div
            className={releases.refreshing ? 'mfc-refreshing' : undefined}
            aria-busy={releases.refreshing || undefined}
          >
            <SoftwareReleases releases={releases.data} />
            <Pagination meta={releases.meta} onChange={setPage} />
          </div>
        ) : (
          <Empty>{license
            ? 'Chưa có bộ cài được phát hành cho bản quyền của bạn.'
            : 'Bộ cài sẽ hiện ở đây sau khi bạn nhận quyền sử dụng.'}</Empty>
        )}
      </div>
    </div>
  );
}
