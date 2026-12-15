import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Pagination from '../../components/common/Pagination';
import SoftwareReleases from '../../components/account/SoftwareReleases';
import { Empty, ErrorMessage, Icon, Loader, Overlay } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import { apiRequest } from '../../services/apiClient';
import { useShop } from '../../state/ShopContext';
import { desktopAdminProfile } from '../../photobooth/desktopServer';

const softwareProfile = '/profile?tab=software#software-licenses';

export default function Download() {
  const [page, setPage] = useState(1);
  const [accessKey, setAccessKey] = useState('');
  const [showingKey, setShowingKey] = useState(false);
  const [revealedOnce, setRevealedOnce] = useState(false);
  const [busy, setBusy] = useState(false);
  const { toast } = useShop();
  const releases = useApiResource(`/downloads/software?page=${page}`, { keepPreviousData: true });
  const { reload: reloadReleases } = releases;
  const licenses = useApiResource('/licenses');
  const license = licenses.data?.find((item) => item.desktop && item.active);

  useEffect(() => {
    window.addEventListener('focus', reloadReleases);
    return () => window.removeEventListener('focus', reloadReleases);
  }, [reloadReleases]);

  function closeKeyModal() {
    setShowingKey(false);
    setAccessKey('');
  }

  async function openKeyModal() {
    if (busy || !license) return;
    setBusy(true);
    try {
      const { data } = await apiRequest(`/licenses/${license.id}/desktop-credentials`, { method: 'POST' });
      setAccessKey(data.key || '');
      setRevealedOnce(true);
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
      toast('Đã sao chép mã kích hoạt.', 'success');
    } catch {
      toast('Hãy chọn và sao chép mã đang hiển thị.', 'error');
    }
  }

  return (
    <div className="mfc-sw-page mfc-sw-download">
      <div className="container mfc-sw-container">
        <header className="mfc-sw-hero-head">
          <h1 className="mfc-sw-hero-title">Tải Photo Booth Desktop</h1>
          <p className="mfc-sw-hero-subtitle">Tải bộ cài cho Windows và dùng mã kích hoạt để kết nối Photo Booth.</p>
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
            <p>Dùng mã kích hoạt <code>MFC-…</code> để kết nối tài khoản VYART với trang quản trị Photo Booth.</p>
            <div className="mfc-sw-download-actions">
              {license && (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={busy}
                  aria-haspopup="dialog"
                  aria-expanded={showingKey}
                  onClick={() => void openKeyModal()}
                >
                  {busy ? 'Đang tải mã…' : 'Xem mã kích hoạt'}
                </button>
              )}
              <Link className="btn btn-outline" to={softwareProfile}>Mã bản quyền và PIN</Link>
              {(revealedOnce || license?.key_issued) && (
                <Link className="btn btn-gold" to={desktopAdminProfile}>Quản trị buồng chụp</Link>
              )}
            </div>
          </li>
          <li className="mfc-sw-panel-block">
            <h2>3. Cài đặt và ghép nối máy chụp</h2>
            <p>Mở mục <strong>Máy chụp</strong> trong trang quản trị buồng chụp. Trong ứng dụng Windows, nhập mã kết nối của máy <code>MFC-DEVICE-…</code> rồi nhập mã ghép nối 6 số.</p>
          </li>
        </ol>

        {showingKey && (
          <Overlay
            title="Mã kích hoạt Photo Booth"
            className="mfc-sw-key-dialog"
            close={closeKeyModal}
            footer={
              <div className="mfc-sw-key-dialog-actions">
                {accessKey && (
                  <button type="button" className="btn btn-gold" onClick={() => void copyKey()}>
                    <Icon name="copy" /> Sao chép mã
                  </button>
                )}
                <Link className="btn btn-outline" to={desktopAdminProfile} onClick={closeKeyModal}>
                  Quản trị buồng chụp
                </Link>
                <button type="button" className="btn btn-outline" onClick={closeKeyModal}>
                  Ẩn mã kích hoạt
                </button>
              </div>
            }
          >
            {accessKey ? (
              <div className="mfc-sw-key-dialog-content">
                <p className="mfc-sw-key-dialog-desc">
                  Dùng mã bên dưới để kết nối tài khoản VYART với trang quản trị Photo Booth. Giữ kín mã này và không chia sẻ công khai.
                </p>
                <div className="mfc-sw-download-key mfc-sw-key-dialog-box">
                  <code>{accessKey}</code>
                </div>
              </div>
            ) : (
              <p className="mfc-sw-key-dialog-desc">
                Mã đã được cấp trước đây. Dùng mã bạn đã lưu để kích hoạt hoặc xem lại trong mục{' '}
                <Link to={softwareProfile} onClick={closeKeyModal}>Mã bản quyền và PIN</Link>.
              </p>
            )}
          </Overlay>
        )}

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
