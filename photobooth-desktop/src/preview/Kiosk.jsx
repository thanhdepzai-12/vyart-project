import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SvgIcon from '../components/SvgIcon';
import BoothHeader from '../components/BoothHeader';
import PinCodeInput from '../components/PinCodeInput';
import BoothStudio from '../pages/BoothStudio';
import BoothResult from '../pages/BoothResult';
import { authorizeMachine, call, hasMachine, mediaBlob, money, saveMachine, boothAssetUrl, boothPage, isDesktopKiosk } from './client';
import './preview.css';

const activeShots = ['authorized', 'review'];
const sampleColors = ['#0e1c15', '#13251b', '#243a2c', '#32483d', '#40382a', '#2e433e'];

function sampleCapture(index) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = sampleColors[index % sampleColors.length];
  ctx.fillRect(0, 0, 960, 720);
  ctx.strokeStyle = '#d8e0dc';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 888, 648);
  ctx.fillStyle = '#e9eee9';
  ctx.font = '54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Ảnh mẫu ' + (index + 1), 480, 370);
  return canvas.toDataURL('image/jpeg', 0.9);
}

export function KioskPage({ title, label, step, description, variant = 'default', customer = false, children }) {
  return (
    <div className={`pb-desktop-kiosk pb-kiosk-wall booth-preview booth-shell${customer ? ' booth-customer' : ''}`}>
      <BoothHeader station={label} step={step} />
      <main id="booth-content" className="booth-preview-main" tabIndex={-1}>
        <section aria-labelledby="booth-page-title" className={`booth-page booth-page--${variant}`}>
          <div className="booth-page-wrap wrap">
            <header className="booth-page-heading" data-enter>
              <h1 id="booth-page-title">{title}</h1>
              {description && <p>{description}</p>}
            </header>
            {children}
          </div>
        </section>
      </main>
    </div>
  );
}

export function FrameProofs({ frames }) {
  if (!frames.length) return null;
  return (
    <div className="booth-proof-stage" aria-hidden="true">
      <div className="booth-proof-prints">
        {frames.slice(0, 3).map((frame) => (
          <img key={frame.frameKey} src={boothAssetUrl(frame.thumbnail_url || frame.frame_url)} alt="" />
        ))}
      </div>
    </div>
  );
}

export function useTask() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(execute) {
    setError('');
    setBusy(true);
    try {
      return await execute();
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}

export function Message({ error, id }) {
  return error ? <p id={id} className="booth-preview-error" role="alert">{error}</p> : null;
}

export function DeviceAccess({ onAuthorized, frames, initialOrigin = '' }) {
  const [origin, setOrigin] = useState(initialOrigin);
  const [token, setToken] = useState('');
  const { busy, error, run } = useTask();
  return <KioskPage customer title="Xác minh access token" variant="setup"
    description="Lấy access token của buồng trong mục Máy chụp trên trang quản trị web.">
    <div className="booth-setup-window">
      <form className="booth-preview-panel booth-account-form" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const accessToken = token.trim();
          const result = await authorizeMachine(accessToken, origin.trim());
          onAuthorized({ ...result, accessToken: isDesktopKiosk ? undefined : accessToken });
        });
      }}>
        <h2>Kết nối máy chụp</h2>
        {isDesktopKiosk && <label>Địa chỉ máy chủ
          <input type="url" placeholder="http://localhost:5180" value={origin}
            onChange={(event) => setOrigin(event.target.value)} autoComplete="url" spellCheck={false} required />
        </label>}
        <label>Access token của máy
          <input type="password" value={token} onChange={(event) => setToken(event.target.value)}
            autoComplete="off" spellCheck={false} required />
        </label>
        <Message error={error} />
        <button className="btn btn-gold" disabled={busy}><SvgIcon name="key" />{busy ? 'Đang xác minh…' : 'Xác minh token'}</button>
        {!isDesktopKiosk && <a className="booth-text-link" href={boothPage('/admins?section=machines')}>Mở trang Máy chụp <SvgIcon name="arrow-right" size={15} /></a>}
      </form>
      <FrameProofs frames={frames} />
    </div>
  </KioskPage>;
}

function Pairing({ access, onPair, onBack, frames }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useTask();
  return <KioskPage customer title="Ghép nối buồng Photo Booth" variant="setup"
    description={`Nhập mã ghép nối của ${access.machineName} trong mục Máy chụp trên web.`}>
    <div className="booth-setup-window">
      <form className="booth-preview-panel booth-account-form" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const paired = await call('pair', { code, accessToken: access.accessToken });
          saveMachine(isDesktopKiosk ? true : paired.key);
          onPair();
        });
      }}>
        <h2>Mã của buồng</h2>
        <PinCodeInput label="Mã ghép nối 6 số" length={6} masked={false} value={code} onChange={setCode}
          aria-invalid={Boolean(error)} aria-describedby={error ? 'booth-pairing-error' : undefined} />
        <Message id="booth-pairing-error" error={error} />
        <button className="btn btn-gold" disabled={busy}>Ghép nối máy</button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={onBack}>Nhập access token khác</button>
      </form>
      <FrameProofs frames={frames} />
    </div>
  </KioskPage>;
}

function PackagePicker({ machine, packages, draft, onDraft, onCheckout, notice }) {
  const { selected, extra } = draft;
  const { busy, error, run } = useTask();
  const pack = packages.find((item) => item.id === selected);
  return <KioskPage customer title="Chọn gói chụp" label={machine.name} step={0} variant="offers"
    description="So sánh số lượt chụp, bản in và khung ảnh trong từng gói.">
    {notice && <p className="booth-notice" role="status">{notice}</p>}
    {packages.length ? <div className="booth-checkout-layout">
      <div className="booth-packages" role="group" aria-label="Gói chụp">
        {packages.map((item) => (
          <button type="button" className="booth-package" key={item.id} aria-pressed={item.id === selected}
            onClick={() => onDraft({ selected: item.id, extra: selected === item.id ? extra : 0 })}>
            <span className="booth-package-frames" aria-hidden="true">
              {item.allowedFrames.slice(0, 3).map((frame) => (
                <img key={frame.frameKey} src={boothAssetUrl(frame.thumbnail_url || frame.frame_url)} alt="" />
              ))}
            </span>
            <span className="booth-package-copy">
              <span className="booth-package-title"><strong>{item.name}</strong><span className="booth-radio" aria-hidden="true" /></span>
              <strong className="booth-package-price">{money(item.price)}</strong>
              <span className="booth-package-facts">{item.captureCount} ảnh chụp <span aria-hidden="true">·</span> {item.prints} bản in</span>
            </span>
          </button>
        ))}
      </div>
      <form className="booth-preview-panel booth-package-summary" onSubmit={(event) => {
        event.preventDefault();
        if (pack) void run(async () => onCheckout(await call('checkout', { packageId: pack.id, extraPrints: extra })));
      }}>
        <h2>Đơn chụp của bạn</h2>
        {pack ? <>
          <div className="booth-summary-line"><span>{pack.name}</span><strong>{money(pack.price)}</strong></div>
          <div className="booth-quantity">
            <div><span id="booth-print-label">Số bản in</span>
              {pack.extraPrice > 0 && <small>{money(pack.extraPrice)} mỗi bản thêm</small>}
            </div>
            <div className="booth-quantity-control" role="group" aria-labelledby="booth-print-label">
              <button type="button" disabled={busy || extra === 0} aria-label="Giảm một bản in"
                onClick={() => onDraft({ selected, extra: extra - 1 })}>−</button>
              <output aria-live="polite">{pack.prints + extra}</output>
              <button type="button" disabled={busy || !pack.extraPrice || extra >= 9} aria-label="Thêm một bản in"
                onClick={() => onDraft({ selected, extra: extra + 1 })}>+</button>
            </div>
          </div>
        </> : <p>Chọn một gói để tính tổng và tạo mã thanh toán.</p>}
        <div className="booth-summary-line booth-summary-total">
          <span>Tổng thanh toán</span><strong aria-live="polite">{pack ? money(pack.price + extra * pack.extraPrice) : '—'}</strong>
        </div>
        <Message error={error} />
        <button className="btn btn-gold" disabled={busy || !pack}>
          <SvgIcon name="qr" />{busy ? 'Đang tạo mã…' : 'Tạo QR thanh toán'}
        </button>
      </form>
    </div> : <p className="booth-notice">Chưa có gói chụp đang mở. Vui lòng báo nhân viên.</p>}
  </KioskPage>;
}

function WaitingPayment({ order, machine, onCancel }) {
  const [info, setInfo] = useState(null);
  const [now, setNow] = useState(Date.now());
  const { busy, error, run } = useTask();
  useEffect(() => {
    if (order.status !== 'waiting') return undefined;
    let live = true;
    void run(async () => {
      const result = await call('order-status', { id: order.id });
      if (live) setInfo(result);
    });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { live = false; clearInterval(timer); };
  }, [order.id, order.status]);
  const ends = Math.max(0, Math.ceil(((info?.expiresAt || order.expiresAt) - now) / 1000));
  const clock = Math.floor(ends / 60) + ':' + String(ends % 60).padStart(2, '0');
  const short = order.status === 'short';
  if (order.status === 'payment_review') return <KioskPage customer title="Thanh toán cần đối soát" label={machine.name}>
    <p>Hãy báo nhân viên mã phiên {order.id}. Nếu đã chuyển khoản, vui lòng chờ nhân viên kiểm tra.</p>
    <button className="btn btn-outline" type="button" onClick={onCancel}>Quay lại chọn gói</button>
  </KioskPage>;
  return <KioskPage customer title={short ? 'Thanh toán còn thiếu' : 'Quét QR thanh toán'} label={machine.name} step={1} variant="payment"
    description={short ? 'Đưa mã phiên cho nhân viên để thanh toán phần còn lại.' : 'Buồng chụp sẽ tự mở sau khi xác nhận đủ tiền.'}>
    <div className="booth-payment-layout">
      <section className="booth-preview-panel booth-receipt" aria-labelledby="booth-receipt-title">
        <h2 id="booth-receipt-title">{order.pack.name}</h2>
        <div className="booth-summary-line"><span>Bản in</span><strong>{order.printCount}</strong></div>
        <div className="booth-summary-line"><span>Mã phiên</span><code>{order.id}</code></div>
        {short && <div className="booth-summary-line"><span>Đã nhận</span><strong>{money(order.received)}</strong></div>}
        <div className={`booth-summary-line booth-summary-total${short ? '' : ' booth-receipt-desktop-total'}`}>
          <span>{short ? 'Còn thiếu' : 'Tổng thanh toán'}</span>
          <strong className="booth-total">{money(short ? order.amount - order.received : order.amount)}</strong>
        </div>
        {info?.bank?.account && !short && <p>{info.bank.bank} · {info.bank.account} · {info.bank.holder}</p>}
        {info?.payment && <p>Nội dung chuyển khoản <code>{info.payment.description || info.payment.reference}</code></p>}
        {!short && <button className="btn btn-outline" disabled={busy}
          onClick={() => void run(async () => { await call('cancel', { id: order.id }); onCancel(); })}>
          <SvgIcon name="arrow-left" size={16} /> Đổi gói hoặc bản in
        </button>}
        <Message error={error} />
      </section>
      {!short && <section className="booth-preview-panel booth-payment-scan" aria-label="Mã thanh toán">
        <div className="booth-summary-line booth-summary-total booth-scan-mobile-total">
          <span>Tổng thanh toán</span><strong>{money(order.amount)}</strong>
        </div>
        <div className="booth-qr-mount">
          {info?.qrDataUrl && ends > 0
            ? <img className="booth-payment-qr" src={info.qrDataUrl} referrerPolicy="no-referrer" alt={info.payment ? 'QR chuyển khoản ngân hàng' : 'QR mô phỏng thanh toán'} />
            : <span role="status">{ends > 0 ? 'Đang tải mã…' : 'QR đã hết hạn'}</span>}
        </div>
        <div className="booth-scan-details"><span>{info?.payment ? 'Chuyển khoản ngân hàng' : 'Bản thử thanh toán'}</span>
          <strong aria-label={'Thời gian còn ' + clock}>{clock}</strong></div>
        <progress className="booth-time-meter" value={ends} max={Math.max(1, Math.ceil((order.expiresAt - order.createdAt) / 1000))}
          aria-label="Thời gian hiệu lực QR" />
        {info?.payUrl && ends > 0 && <a className="booth-text-link" href={info.payUrl} target="_blank" rel="noreferrer">
          {info.payment ? 'Mở trang thanh toán' : 'Mở trang thanh toán thử'} <SvgIcon name="arrow-right" size={15} />
        </a>}
      </section>}
    </div>
  </KioskPage>;
}

function FramePicker({ order, machine, onSelect }) {
  const { busy, error, run } = useTask();
  return <KioskPage customer title="Chọn khung ảnh" label={machine.name} step={2} variant="frames"
    description={`${order.pack.name} · ${order.pack.captureCount} ảnh chụp · ${order.printCount} bản in`}>
    <Message error={error} />
    <div className="booth-frame-choices" role="group" aria-label="Khung trong gói">
      {order.pack.allowedFrames.map((frame) => <button type="button" className="booth-package booth-frame-option" key={frame.frameKey}
        disabled={busy} onClick={() => void run(async () => onSelect(await call('choose-frame', { id: order.id, frameKey: frame.frameKey })))}>
        <span className="booth-package-frames"><img src={boothAssetUrl(frame.thumbnail_url || frame.frame_url)} alt="" /></span>
        <span className="booth-package-title"><strong>{frame.name}</strong><SvgIcon name="arrow-right" size={17} /></span>
      </button>)}
    </div>
  </KioskPage>;
}

function PaidCapture({ order, config, categories, machine, onUpdate }) {
  const [photos, setPhotos] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const savedShot = useRef(null);
  const isReview = order.status === 'review';
  const orderId = order.id;
  const paths = (order.photos || []).join(',');
  useEffect(() => {
    let active = true;
    const objectUrls = [];
    const load = async () => {
      try {
        const urls = await Promise.all(paths.split(',').filter(Boolean).map(async (path) => {
          const blob = await mediaBlob(path);
          if (!active) return null;
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          return url;
        }));
        if (active) { setPhotos(urls); setError(''); }
      } catch (err) {
        if (active) setError(err.message);
      }
    };
    void load();
    return () => { active = false; objectUrls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [orderId, isReview, loadAttempt]);

  function toggleFullscreen() {
    const result = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    void result?.then(() => setIsFullscreen(Boolean(document.fullscreenElement))).catch(() => {});
  }

  const paidSession = useMemo(() => ({
    printCount: order.printCount,
    share: (dataUrl) => call('share', { id: orderId, dataUrl }),
    async finish(dataUrl) {
      await call('finish', { id: orderId, dataUrl });
      onUpdate(null);
    },
  }), [orderId, order.printCount, onUpdate]);
  if (error || !photos || (isReview && photos.length !== order.pack.captureCount)) {
    return <KioskPage customer title={error ? 'Không tải được ảnh' : 'Đang chuẩn bị phiên'}>
      <Message error={error} />
      {error && <button className="btn btn-outline" onClick={() => setLoadAttempt((value) => value + 1)}>Thử tải lại ảnh</button>}
    </KioskPage>;
  }
  if (isReview) return <BoothResult key={orderId} frames={order.pack.allowedFrames} categories={categories}
    initialFrame={order.selectedFrame} photos={photos} initialFilterId={order.filterId || 'original'}
    paidSession={paidSession} station={machine.name} isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />;
  return <BoothStudio key={orderId} selectedFrame={order.selectedFrame} config={config} initialPhotos={photos}
    captureCount={order.pack.captureCount} sampleCapture={isDesktopKiosk ? undefined : sampleCapture} station={machine.name}
    isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen}
    onCapturePhoto={async (index, dataUrl) => {
      savedShot.current = await call('record-shot', { id: orderId, index, dataUrl });
    }}
    onProceedToResult={({ filterId }) => {
      if (savedShot.current?.status === 'review') onUpdate({ ...savedShot.current, filterId });
    }} />;
}

export function Booth({ setup = {}, initialOrigin = '' }) {
  const [paired, setPaired] = useState(hasMachine);
  const [access, setAccess] = useState(null);
  const [origin, setOrigin] = useState(initialOrigin);
  const [machine, setMachine] = useState(null);
  const [settings, setSettings] = useState(setup);
  const [packages, setPackages] = useState([]);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState({ selected: '', extra: 0 });

  const onUpdate = useCallback((next) => {
    setOrder(next);
    if (!next) setDraft({ selected: '', extra: 0 });
  }, []);
  const unpair = useCallback(() => {
    saveMachine(null);
    setMachine(null);
    setOrder(null);
    setPaired(false);
  }, []);
  useEffect(() => {
    if (!paired || (activeShots.includes(order?.status) && order?.selectedFrame)) return undefined;
    let active = true;
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await call('machine-state');
        if (!active) return;
        setMachine(response.machine);
        setSettings(response);
        setPackages(response.packages);
        setOrder((previous) => response.order?.id === previous?.id && previous?.selectedFrame ? previous : response.order);
        if (order?.status === 'waiting' && !response.order && Date.now() >= order.expiresAt) {
          setNotice('QR đã hết hạn. Bạn có thể tạo lại QR.');
        }
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.message);
        if (err.status === 401) unpair();
      }
    }
    void refresh();
    const interval = setInterval(refresh, 1200);
    document.addEventListener('visibilitychange', refresh);
    return () => { active = false; clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, [paired, order?.id, order?.status, Boolean(order?.selectedFrame), unpair]);

  useEffect(() => {
    if (!paired || !activeShots.includes(order?.status) || !order?.selectedFrame) return undefined;
    let active = true;
    const interval = setInterval(() => {
      void call('machine-state').catch((failure) => { if (active && failure.status === 401) unpair(); });
    }, 7000);
    return () => { active = false; clearInterval(interval); };
  }, [paired, order?.status, Boolean(order?.selectedFrame), unpair]);

  if (!paired) {
    const frames = setup.frames || [];
    return access ? <Pairing access={access} frames={frames} onBack={() => setAccess(null)}
      onPair={() => { setAccess(null); setPaired(true); }} />
      : <DeviceAccess frames={frames} initialOrigin={origin}
        onAuthorized={(next) => { setAccess(next); if (next.origin) setOrigin(next.origin); }} />;
  }
  if (!machine) return <KioskPage customer title="Đang kết nối buồng"><Message error={error} /></KioskPage>;
  if (!order) return <PackagePicker machine={machine} packages={packages} draft={draft} onDraft={setDraft}
    notice={notice} onCheckout={(next) => { setNotice(''); setOrder(next); }} />;
  if (!activeShots.includes(order.status)) return <WaitingPayment key={order.id} order={order} machine={machine} onCancel={() => setOrder(null)} />;
  if (!order.selectedFrame) return <FramePicker order={order} machine={machine} onSelect={onUpdate} />;
  return <PaidCapture order={order} config={settings.config} categories={settings.categories || []} machine={machine} onUpdate={onUpdate} />;
}

