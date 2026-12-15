import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { lazy, Suspense, useState } from 'react';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import { currency, formatDate, itemKey, statuses } from '../../utils/shop';
import { productImageSrc, productImageSrcSet } from '../../utils/assets';
import { Empty, ErrorMessage, Icon, Loader, Overlay, Status } from '../../components/common/UI';
import AccountSettings from '../../components/account/AccountSettings';
import AddressBook from '../../components/account/AddressBook';
import BankInstructions from '../../components/checkout/BankInstructions';
import SepaySettings from '../../components/checkout/SepaySettings';
import useApiResource from '../../hooks/useApiResource';
import useDesktopInstaller from '../../hooks/useDesktopInstaller';
import Pagination from '../../components/common/Pagination';
import PinCodeInput from '../../components/common/PinCodeInput';
import OrderActions, { paymentLabels } from '../../components/checkout/OrderActions';
import { apiRequest, buildQuery } from '../../services/apiClient';
import { desktopAdminProfile, desktopAdminUrl, desktopServerOrigin } from '../../photobooth/desktopServer';
import '../../styles/profile.css';

const ProfilePhotos = lazy(() => import('./ProfilePhotos'));

const accountLinks = [
  { key: 'account', label: 'Thông tin cá nhân', icon: 'user', to: '/profile?tab=account' },
  { key: 'addresses', label: 'Địa chỉ giao hàng', icon: 'location-dot', to: '/profile?tab=addresses' },
  { key: 'history', label: 'Lịch sử giao dịch', icon: 'receipt', to: '/profile?tab=history&type=software' },
  { key: 'software', label: 'Phần mềm của tôi', icon: 'key', to: '/profile?tab=software' },
  { key: 'photos', label: 'Ảnh đã chụp', icon: 'images', to: '/profile?tab=photos' },
];

const historyLinks = [
  { key: 'software', label: 'Phần mềm', to: '/profile?tab=history&type=software' },
  { key: 'products', label: 'Sản phẩm đã mua', to: '/profile?tab=history&type=products' },
];

const orderFilters = [
  ['', 'Tất cả'],
  ...Object.entries(statuses).map(([status, [label]]) => [status, status === 'pending' ? 'Chờ xác nhận đơn' : label]),
];

const paymentStatusColors = {
  paid: 'green',
  unpaid: 'orange',
  pending_verification: 'orange',
  failed: 'red',
  refunded: 'blue',
};

function accountAvatar(user) {
  let hash = 0;
  for (const character of String(user.id ?? user.email)) {
    hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  }
  return `/Images/avatars/chibi-${String((hash % 8) + 1).padStart(2, '0')}.webp`;
}

export default function Profile() {
  const { user, logout } = useAuth();
  const { toast } = useShop();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const [signingOut, setSigningOut] = useState(false);
  const desktopAdmin = useApiResource('/licenses/desktop-admin');
  const tab = params.get('tab');
  const paymentId = params.get('softwarePayment');
  const purchaseLink = Boolean(paymentId || hash === '#software-purchases');
  const view = tab === 'photos' ? 'photos'
    : purchaseLink ? 'history'
    : tab === 'software' || hash === '#software-licenses' ? 'software'
    : tab === 'photobooth' ? 'photobooth'
    : tab === 'addresses' ? 'addresses'
    : tab === 'account' ? 'account' : 'history';
  const historyType = purchaseLink || params.get('type') === 'software' ? 'software' : 'products';

  async function signout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout(() => navigate('/', { replace: true }));
      toast('Đã đăng xuất.', 'success');
    } catch {
      toast('Chưa thể đăng xuất. Hãy thử lại.', 'error');
      setSigningOut(false);
    }
  }

  return (
    <div className="container account-page">
      <aside className="account-sidebar" aria-label="Hồ sơ của tôi">
        <div className="account-identity">
          <img className="account-avatar" src={accountAvatar(user)} alt="" width="64" height="64" />
          <div>
            <strong>{user.name || user.email}</strong>
            {user.name && <p>{user.email}</p>}
          </div>
        </div>
        <nav className="account-nav" aria-label="Các mục hồ sơ">
          {accountLinks.map(({ key, label, icon, to }) => (
            <Link to={to} key={key} aria-current={view === key ? 'page' : undefined}>
              <Icon name={icon} /> {label}
            </Link>
          ))}
          {desktopAdmin.data?.available && (
            <Link to={desktopAdminProfile} aria-current={view === 'photobooth' ? 'page' : undefined}>
              <Icon name="camera" /> Quản trị buồng chụp
            </Link>
          )}
        </nav>
        <button className="account-signout" type="button" disabled={signingOut} onClick={signout}>
          <Icon name="right-from-bracket" /> {signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </button>
      </aside>
      <section className="account-panel" aria-labelledby="account-panel-title">
        {view === 'account' && (
          <>
            <h1 id="account-panel-title">Thông tin cá nhân</h1>
            <AccountSettings />
          </>
        )}
        {view === 'addresses' && (
          <>
            <h1 id="account-panel-title">Địa chỉ giao hàng</h1>
            <AddressBook returnToCheckout={params.get('return') === 'checkout'} />
          </>
        )}
        {view === 'history' && (
          <>
            <h1 id="account-panel-title">Lịch sử giao dịch</h1>
            <nav className="account-history-tabs" aria-label="Loại giao dịch">
              {historyLinks.map(({ key, label, to }) => (
                <Link to={to} key={key} aria-current={historyType === key ? 'page' : undefined}>
                  {label}
                </Link>
              ))}
            </nav>
            {historyType === 'software' ? (
              <ProfileSoftware key={paymentId || 'purchases'} paymentId={paymentId} purchaseHistory
                desktopAccess={desktopAdmin.data} onDesktopCredentials={desktopAdmin.reload} />
            ) : (
              <ProfileOrders key={params.get('order') || 'orders'} requestedOrder={params.get('order')} />
            )}
          </>
        )}
        {view === 'software' && (
          <>
            <h1 id="account-panel-title">Phần mềm của tôi</h1>
            <ProfileSoftware key="licenses" desktopAccess={desktopAdmin.data} onDesktopCredentials={desktopAdmin.reload} />
          </>
        )}
        {view === 'photos' && (
          <>
            <h1 id="account-panel-title">Ảnh đã chụp</h1>
            <Suspense fallback={<Loader text="Đang tải thư viện ảnh của bạn..." />}>
              <ProfilePhotos />
            </Suspense>
          </>
        )}
        {view === 'photobooth' && (
          <>
            <h1 id="account-panel-title">Quản trị buồng chụp</h1>
            {params.get('payments') === 'sepay' ? <>
              <Link className="btn btn-outline" to={desktopAdminProfile}>Quay lại quản trị buồng chụp</Link>
              <SepaySettings scope="booth" />
            </> : <ProfilePhotoBooth access={desktopAdmin} />}
          </>
        )}
      </section>
    </div>
  );
}

function ProfilePhotoBooth({ access }) {
  const { toast } = useShop();
  if (access.loading) return <Loader />;
  if (access.error) return <ErrorMessage error={access.error} />;
  if (!access.data?.available) {
    return (
      <div className="mfc-sw-key-banner">
        <p>Mở mục Phần mềm của tôi và chọn Xem mã kết nối và PIN để thiết lập buồng chụp.</p>
        <Link className="btn btn-outline" to="/profile?tab=software">Phần mềm của tôi</Link>
      </div>
    );
  }

  const origin = desktopServerOrigin();
  return (
    <div className="mfc-sw-key-banner account-booth-setup">
      <p>Mở trang quản trị, dán mã kích hoạt <code>MFC-…</code> rồi đăng nhập bằng PIN đã đặt trong tài khoản.</p>
      <div className="mfc-commerce-actions">
        <a className="btn btn-gold" href={desktopAdminUrl(access.data.workspace)} target="_blank" rel="noopener noreferrer">
          Mở trang quản trị <Icon name="arrow-up-right-from-square" />
        </a>
        <Link className="btn btn-outline" to="/profile?tab=software">Xem mã kết nối và PIN</Link>
        <Link className="btn btn-outline" to="/profile?tab=photobooth&payments=sepay">Cài đặt thanh toán</Link>
      </div>
      <p>Trong trang quản trị, vào <strong>Máy chụp</strong> và cấp mã kết nối <code>MFC-DEVICE-…</code>. Trong ứng dụng Windows, nhập mã kết nối rồi nhập mã ghép nối 6 số.</p>
      <p><strong>Địa chỉ máy chủ</strong></p>
      <code className="mfc-license-key">{origin}</code>
      <div className="mfc-commerce-actions">
        <button type="button" className="btn btn-outline" onClick={() => void copyDesktopValue(origin, toast)}>
          Sao chép địa chỉ máy chủ
        </button>
      </div>
      {origin === 'http://localhost:5180' && (
        <p>Dùng địa chỉ này trên máy đang chạy máy chủ Photo Booth. Với máy khác cùng Wi-Fi, dùng địa chỉ Wi-Fi của máy chủ.</p>
      )}
    </div>
  );
}

async function copyDesktopValue(value, toast) {
  try {
    await navigator.clipboard.writeText(value);
    toast('Đã sao chép.', 'success');
  } catch {
    toast('Hãy bôi đen và sao chép nội dung đang hiển thị.', 'warning');
  }
}

function ProfileOrders({ requestedOrder }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const resource = useApiResource(`/orders${buildQuery({ page, status })}`, {
    keepPreviousData: true,
  });
  const orders = resource.data ?? [];

  return (
    <>
      <div className="account-order-filters" role="group" aria-label="Lọc theo tiến độ xử lý đơn hàng">
        {orderFilters.map(([value, label]) => (
          <button
            key={value}
            className="btn btn-outline"
            type="button"
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {resource.loading ? (
        <Loader text="Đang tải đơn hàng…" />
      ) : resource.error ? (
        <ErrorMessage error={resource.error} />
      ) : !orders.length ? (
        <div className="account-orders-empty">
          <Icon name="bag-shopping" />
          <p>{status ? 'Chưa có đơn hàng ở trạng thái này.' : 'Bạn chưa có đơn hàng nào.'}</p>
          {!status && (
            <Link className="btn btn-gold" to="/products">
              Xem sản phẩm
            </Link>
          )}
        </div>
      ) : (
        <div
          className={`account-orders${resource.refreshing ? ' mfc-refreshing' : ''}`}
          aria-busy={resource.refreshing || undefined}
        >
          <div className="account-order-columns" aria-hidden="true">
            <span>Mã đơn</span>
            <span>Thành tiền</span>
            <span>Thanh toán</span>
            <span>Xử lý đơn</span>
          </div>
          {orders.map((order, index) => (
            <details
              className="account-order"
              key={order.id}
              open={requestedOrder ? requestedOrder === String(order.id) : index === 0}
            >
              <summary className="account-order-summary">
                <span className="account-order-code">
                  <strong>
                    Mã đơn: {order.code || `#${String(order.id).slice(0, 8).toUpperCase()}`}
                  </strong>
                  <small>{formatDate(order.createdAt)}</small>
                </span>
                <strong className="account-order-total">{currency(order.totalAmount)}</strong>
                <span className="account-order-statuses">
                  <span className="account-order-status" role="group" aria-label="Thanh toán">
                    <span className="account-order-status-label" aria-hidden="true">Thanh toán</span>
                    <span className={`status-tag status-${paymentStatusColors[order.payment?.status] ?? 'default'}`}>
                      {paymentLabels[order.payment?.status] ?? 'Chưa có thông tin'}
                    </span>
                  </span>
                  <span className="account-order-status" role="group" aria-label="Xử lý đơn">
                    <span className="account-order-status-label" aria-hidden="true">Xử lý đơn</span>
                    <Status value={order.status} />
                  </span>
                </span>
                <Icon name="chevron-down" />
              </summary>
              <div className="account-order-body">
                {(order.items || []).map((item, line) => (
                  <div className="account-order-item" key={`${itemKey(item)}:${line}`}>
                    <div className="account-order-image">
                      <img
                        src={productImageSrc(item.img)}
                        srcSet={productImageSrcSet(item.img)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <strong>{item.title}</strong>
                    <span className="account-order-qty">Số lượng {Number(item.qty || 1)}</span>
                    <span className="account-order-line-price">
                      {currency(Number(item.currentPrice || 0) * Number(item.qty || 1))}
                    </span>
                  </div>
                ))}
                <OrderActions
                  order={order}
                  reload={resource.reload}
                  openByDefault={requestedOrder === String(order.id)}
                />
                <Link className="btn btn-outline account-order-shop" to="/products">
                  Mua lại
                </Link>
              </div>
            </details>
          ))}
        </div>
      )}
      <Pagination meta={resource.meta} onChange={setPage} />
    </>
  );
}

function ProfileSoftware({ paymentId, purchaseHistory = false, desktopAccess, onDesktopCredentials }) {
  const canDownloadInstaller = useDesktopInstaller();
  const { toast } = useShop();
  const [purchasePage, setPurchasePage] = useState(1);
  const [licensePage, setLicensePage] = useState(1);
  const [payment, setPayment] = useState(paymentId);
  const [issuedKey, setIssuedKey] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [pinVisible, setPinVisible] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinConfirmation, setPinConfirmation] = useState('');
  const [pinError, setPinError] = useState('');
  const [busy, setBusy] = useState(false);
  const purchases = useApiResource(
    purchaseHistory ? `/software/purchases?page=${purchasePage}` : null,
    { keepPreviousData: true },
  );
  const licenses = useApiResource(purchaseHistory ? null : `/licenses?page=${licensePage}`, {
    keepPreviousData: true,
  });
  const instructions = useApiResource(payment ? `/software/purchases/${payment}/payment` : null);

  async function issueLicenseKey(licenseId) {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await apiRequest(`/licenses/${licenseId}/key`, { method: 'POST' });
      setIssuedKey(data.key);
      licenses.reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function showDesktopCredentials(path) {
    if (busy) return;
    setBusy(true);
    setPinVisible(false);
    setCredentials(null);
    try {
      const { data } = await apiRequest(path, { method: 'POST' });
      setCredentials(data);
      onDesktopCredentials();
      requestAnimationFrame(() => document.getElementById('software-credentials')?.scrollIntoView?.({ block: 'nearest' }));
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function openPinDialog() {
    setPin('');
    setPinConfirmation('');
    setPinError('');
    setPinVisible(false);
    setPinDialogOpen(true);
  }

  async function saveDesktopPin(event) {
    event.preventDefault();
    if (busy) return;
    if (pin !== pinConfirmation) {
      setPinError('Hai mã PIN chưa trùng khớp.');
      return;
    }
    setPinError('');
    setBusy(true);
    try {
      const { data } = await apiRequest(`/licenses/${credentials.license_id}/desktop-pin`, {
        method: 'PUT',
        body: { pin, pin_confirmation: pinConfirmation },
      });
      setCredentials(data);
      setPinDialogOpen(false);
      setPin('');
      setPinConfirmation('');
      toast('Đã lưu PIN quản trị.', 'success');
    } catch (error) {
      setPinError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const credentialPanel = credentials && (
    <section id="software-credentials" className="mfc-sw-key-banner mfc-desktop-credentials" aria-labelledby="desktop-credentials-title">
      <div className="mfc-desktop-credentials-header">
        <span className="mfc-desktop-credentials-icon"><Icon name="desktop" /></span>
        <h3 id="desktop-credentials-title">Kết nối Photo Booth Desktop</h3>
        <button type="button" className="btn btn-outline mfc-credentials-icon-button"
          aria-label="Ẩn thông tin kết nối" title="Ẩn thông tin kết nối" onClick={() => setCredentials(null)}>
          <Icon name="xmark" />
        </button>
      </div>
      {credentials.key ? (
        <div className="mfc-desktop-credentials-key">
          <div>
            <span className="mfc-desktop-credentials-label">Mã kích hoạt</span>
            <code className="mfc-license-key">{credentials.key}</code>
          </div>
          <button type="button" className="btn btn-outline" onClick={() => void copyDesktopValue(credentials.key, toast)}>
            <Icon name="copy" /> Sao chép mã kết nối
          </button>
        </div>
      ) : (
        <p>Bản quyền này đã dùng mã kích hoạt được cấp theo luồng cũ. Bạn có thể dùng lại mã đã lưu.</p>
      )}
      <div className="mfc-commerce-actions mfc-desktop-credentials-links">
        {desktopAccess?.available && (
          <a className="btn btn-gold" href={desktopAdminUrl(desktopAccess.workspace)} target="_blank" rel="noopener noreferrer">
            Mở trang quản trị <Icon name="arrow-up-right-from-square" />
          </a>
        )}
        <Link className="btn btn-outline" to={desktopAdminProfile}>Địa chỉ máy chủ</Link>
      </div>
      <div className="mfc-desktop-credentials-pin">
        <div>
          <span className="mfc-desktop-credentials-label">PIN quản trị</span>
          {credentials.pin ? (
            <div className="mfc-desktop-credentials-pin-value">
              <code className="mfc-desktop-pin-digits" aria-live="polite">
                {pinVisible ? credentials.pin : <><span aria-hidden="true">••••</span><span className="visually-hidden">PIN đang ẩn</span></>}
              </code>
              <button type="button" className="btn btn-outline mfc-credentials-icon-button"
                aria-label={pinVisible ? 'Ẩn mã PIN' : 'Hiện mã PIN'} title={pinVisible ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                onClick={() => setPinVisible(!pinVisible)}>
                <Icon name={pinVisible ? 'eye-slash' : 'eye'} />
              </button>
            </div>
          ) : <span className="mfc-desktop-pin-unset">Chưa đặt mã PIN</span>}
        </div>
        <button type="button" className="btn btn-outline" aria-haspopup="dialog" onClick={openPinDialog}>
          <Icon name="key" /> {credentials.pin ? 'Đặt lại mã PIN' : 'Đặt mã PIN'}
        </button>
      </div>
      {pinDialogOpen && (
        <Overlay title={credentials.pin ? 'Đặt lại mã PIN' : 'Đặt mã PIN'} className="mfc-profile-pin-dialog"
          close={() => { if (!busy) setPinDialogOpen(false); }}>
          <form className="mfc-profile-pin-form" onSubmit={saveDesktopPin}>
            <p className="mfc-profile-pin-hint">Dùng 4 chữ số để mở khu vực quản trị trên ứng dụng Photo Booth Desktop.</p>
            <PinCodeInput label="PIN mới" value={pin} autoComplete="new-password" disabled={busy}
              onChange={(value) => { setPin(value); setPinError(''); }} />
            <PinCodeInput label="Nhập lại PIN" value={pinConfirmation} autoComplete="new-password" disabled={busy}
              onChange={(value) => { setPinConfirmation(value); setPinError(''); }}
              aria-invalid={Boolean(pinError && pin !== pinConfirmation) || undefined}
              aria-describedby={pinError ? 'desktop-pin-error' : undefined} />
            {pinError && <p className="mfc-profile-pin-error" id="desktop-pin-error" role="alert">{pinError}</p>}
            <div className="mfc-profile-pin-actions">
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setPinDialogOpen(false)}>Hủy</button>
              <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu PIN'}</button>
            </div>
          </form>
        </Overlay>
      )}
    </section>
  );

  return (
    <div className="mfc-sw-account-sections">
      {purchaseHistory ? (
        <section id="software-purchases" className="mfc-sw-panel-block">
          <div className="mfc-sw-panel-head">
            <h2>Giao dịch phần mềm</h2>
            <Link to="/software" className="btn btn-outline mfc-sw-row-btn">
              Xem gói phần mềm
            </Link>
          </div>
          {purchases.loading && <Loader />}
          {purchases.error && <p role="alert">{purchases.error.message}</p>}
          {purchases.data?.length === 0 && <Empty>Bạn chưa có giao dịch phần mềm.</Empty>}
          {credentialPanel}
          <div
            className={`mfc-sw-rows${purchases.refreshing ? ' mfc-refreshing' : ''}`}
            aria-busy={purchases.refreshing || undefined}
          >
            {purchases.data?.map((row) => (
              <article key={row.id} className="mfc-sw-row-card mfc-sw-row-stack">
                <div className="mfc-sw-row-main">
                  <div className="mfc-sw-row-info">
                    <strong>
                      {row.product} · {row.plan}
                    </strong>
                    <p>
                      {row.code} · {currency(row.amount)} ·{' '}
                      {row.status === 'paid' ? 'Đã xác nhận' : 'Chờ xác nhận chuyển khoản'}
                    </p>
                  </div>
                  {row.status === 'unpaid' && (
                    <div className="mfc-commerce-actions">
                      <Link
                        className="btn btn-gold mfc-sw-row-btn"
                        to={`/checkout/payment?type=software&id=${row.id}`}
                      >
                        Thanh toán QR
                      </Link>
                      <button
                        className="btn btn-outline mfc-sw-row-btn"
                        type="button"
                        onClick={() => setPayment(String(payment) === String(row.id) ? null : row.id)}
                      >
                        Thông tin chuyển khoản
                      </button>
                    </div>
                  )}
                  {row.status === 'paid' && row.desktop && (
                    <button className="btn btn-outline mfc-sw-row-btn" type="button" disabled={busy}
                      onClick={() => void showDesktopCredentials(`/software/purchases/${row.id}/desktop-credentials`)}>
                      Xem mã kết nối và PIN
                    </button>
                  )}
                </div>
                {String(payment) === String(row.id) && (
                  <div className="mfc-sw-bank-wrap">
                    {instructions.loading && <Loader />}
                    {instructions.error && <p role="alert">{instructions.error.message}</p>}
                    <BankInstructions key={payment} data={instructions.data} path={`/software/purchases/${payment}/payment`} onPaid={purchases.reload} />
                  </div>
                )}
              </article>
            ))}
          </div>
          <Pagination meta={purchases.meta} onChange={setPurchasePage} />
        </section>
      ) : (
        <section id="software-licenses" className="mfc-sw-panel-block">
          <div className="mfc-sw-panel-head">
            <h2>Bản quyền của tôi</h2>
            {canDownloadInstaller && (issuedKey || licenses.data?.some((license) => license.active)) && (
              <Link className="btn btn-gold mfc-sw-row-btn" to="/download">
                Tải ứng dụng
              </Link>
            )}
          </div>
          {licenses.loading && <Loader />}
          {licenses.error && <p role="alert">{licenses.error.message}</p>}
          {licenses.data?.length === 0 && <Empty>Bạn chưa có bản quyền.</Empty>}
          {credentialPanel}
          {issuedKey && (
            <div className="mfc-sw-key-banner" role="status">
              <p>
                Dùng mã này để kích hoạt VYART Photo Booth. Mã chỉ hiện một lần và cũng được gửi đến email của bạn.
              </p>
              <code className="mfc-license-key">{issuedKey}</code>
              <div className="mfc-commerce-actions">
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(issuedKey);
                      toast('Đã sao chép mã kích hoạt vào clipboard.', 'success');
                    } catch {
                      toast('Hãy bôi đen và sao chép mã thủ công.', 'warning');
                    }
                  }}
                >
                  Sao chép mã kích hoạt
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setIssuedKey(null)}>
                  Đã lưu mã
                </button>
              </div>
            </div>
          )}
          <div
            className={`mfc-sw-rows${licenses.refreshing ? ' mfc-refreshing' : ''}`}
            aria-busy={licenses.refreshing || undefined}
          >
            {licenses.data?.map((license) => (
              <article key={license.id} className="mfc-sw-row-card">
                <div className="mfc-sw-row-info">
                  <strong>
                    {license.product} · {license.plan}
                  </strong>
                  <p>
                    {license.active ? 'Đang hoạt động' : 'Hết hạn hoặc đã thu hồi'}
                    {license.expires_at ? ` · Hạn ${formatDate(license.expires_at)}` : ''}
                  </p>
                </div>
                {license.active && license.desktop && (
                  <button type="button" className="btn btn-outline mfc-sw-row-btn" disabled={busy}
                    onClick={() => void showDesktopCredentials(`/licenses/${license.id}/desktop-credentials`)}>
                    Xem mã kết nối và PIN
                  </button>
                )}
                {license.active && !license.desktop && !license.key_issued && (
                  <button
                    type="button"
                    className="btn btn-outline mfc-sw-row-btn"
                    disabled={busy}
                    onClick={() => void issueLicenseKey(license.id)}
                  >
                    Tạo mã kích hoạt
                  </button>
                )}
              </article>
            ))}
          </div>
          <Pagination meta={licenses.meta} onChange={setLicensePage} />
        </section>
      )}
    </div>
  );
}
