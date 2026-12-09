import { useCallback, useEffect, useState } from 'react';
import SvgIcon from '../components/SvgIcon';
import PinCodeInput from '../components/PinCodeInput';
import AdminConsole from '../admin/AdminConsole';
import { Booth, KioskPage, FrameProofs, Message, useTask } from './Kiosk';
import Operations, { operationTabs } from './Operations';
import { boothBasePath, boothPage, boothProfile, call, download, mediaBlob, money, readShift, saveShift, statusLabels } from './client';

function Activation({ onActivated, frames }) {
  const [key, setKey] = useState('');
  const { busy, error, run } = useTask();
  return <KioskPage title="Kích hoạt Photo Booth" variant="setup"
    description="Kết nối ứng dụng với bản quyền Photo Booth Desktop trong tài khoản MYFCam của bạn.">
    <div className="booth-setup-window">
      <form className="booth-preview-panel booth-account-form" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => { await call('activate', { key }); await onActivated(); });
      }}>
        <h2>Mã kết nối</h2>
        <label>Mã access API
          <input value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off"
            autoCapitalize="none" spellCheck={false} required />
        </label>
        <Message error={error} />
        <button className="btn btn-gold" disabled={busy}><SvgIcon name="key" />{busy ? 'Đang xác minh…' : 'Kích hoạt ứng dụng'}</button>
        <a className="booth-text-link" href={boothProfile}>Lấy mã trong Phần mềm của tôi <SvgIcon name="arrow-right" size={15} /></a>
      </form>
      <FrameProofs frames={frames} />
    </div>
  </KioskPage>;
}

function SignIn({ role, onSignIn }) {
  const [pin, setPin] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [workers, setWorkers] = useState([]);
  const { error, busy, run } = useTask();
  useEffect(() => {
    if (role === 'employee') void run(async () => setWorkers(await call('roster')));
  }, [role]);
  return <KioskPage title={role === 'admin' ? 'Đăng nhập quản trị' : 'Đăng nhập ca làm việc'} variant="pin"
    description={role === 'admin' ? 'Dùng PIN đã đặt trong Phần mềm của tôi.' : 'Chọn tên và nhập PIN do quản trị viên cấp.'}>
    <form className="booth-preview-panel booth-sign-in" onSubmit={(event) => {
      event.preventDefault();
      void run(async () => {
        const shift = await call('login', { role, employeeId, pin });
        saveShift(role, shift);
        onSignIn(shift);
      });
    }}>
      {role === 'employee' && <label>Nhân viên
        <select value={employeeId} required onChange={(event) => setEmployeeId(event.target.value)}>
          <option value="">{workers.length ? 'Chọn tên của bạn' : 'Chưa cấp tài khoản nhân viên'}</option>
          {workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.name}</option>)}
        </select>
      </label>}
      <PinCodeInput label="PIN 4 số" value={pin} onChange={setPin}
        aria-invalid={Boolean(error)} aria-describedby={error ? 'booth-login-error' : undefined} />
      <Message id="booth-login-error" error={error} />
      <button className="btn btn-gold" disabled={busy}>Đăng nhập</button>
      {role === 'admin' && <a className="booth-text-link" href={boothProfile}>Mở Phần mềm của tôi <SvgIcon name="arrow-right" size={15} /></a>}
      {role === 'admin' && import.meta.env.VITE_BOOTH_STOREFRONT_URL && (
        <a className="booth-text-link" href={boothPage('/activate-booth' + window.location.search)}>Nhập mã kết nối mới</a>
      )}
    </form>
  </KioskPage>;
}

function Operator({ role, setup }) {
  const [shift, setShift] = useState(() => readShift(role));
  const [data, setData] = useState(setup);
  const logOut = useCallback(() => {
    saveShift(role, null);
    setShift(null);
  }, [role]);
  async function endShift() {
    try { await call('logout', {}, role); }
    finally { logOut(); }
  }
  if (!shift) return <SignIn role={role} onSignIn={async (session) => {
    setData(await call('bootstrap', {}, role));
    setShift(session);
  }} />;
  if (role === 'employee') return (
    <div className="admin-dashboard booth-admin ops-employee">
      <header className="ops-shift-header">
        <div className="dash-brand"><span className="dash-brand-mark"><SvgIcon name="camera" /></span>
          <div><strong>{shift.name}</strong><span>Ca làm việc</span></div>
        </div>
        <div className="dash-header-actions">
          <a className="dash-button secondary" href={boothPage('/booth')}>Mở buồng chụp</a>
          <button className="dash-button secondary" onClick={() => void endShift()}>Kết thúc ca</button>
        </div>
      </header>
      <main className="dash-main"><Operations tab="sessions" role={role} onExpired={logOut} /></main>
    </div>
  );
  const section = new URLSearchParams(window.location.search).get('section');
  const overview = section === 'admin' ? 'overview' : section;
  return <AdminConsole {...data} appVersion={import.meta.env.VITE_BOOTH_STOREFRONT_URL ? '4.0' : 'preview'}
    initialTab={overview} extraTabs={operationTabs} externalAdminPin accountUrl={boothProfile}
    onTabLocation={(tab) => boothPage('/admins?section=' + tab)}
    onExtraTab={(tab) => <Operations key={tab} tab={tab} role={role} onExpired={logOut} />}
    onDataUpdated={(patch) => setData((current) => ({ ...current, ...patch }))}
    onExitAdmin={() => window.location.assign(boothPage('/booth'))}
    onLicenseCleared={() => void endShift()}
    onSignOut={() => void endShift()} />;
}

function PaymentSimulator({ id }) {
  const [order, setOrder] = useState(null);
  const [amount, setAmount] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const { error, busy, run } = useTask();
  useEffect(() => {
    void run(async () => {
      const result = await call('payment-view', { paymentToken: id });
      setOrder(result);
      setAmount(String(result.amount));
    });
  }, [id]);
  useEffect(() => {
    if (!order?.sepay || order.status !== 'waiting') return undefined;
    let active = true;
    let timer;
    const started = Date.now();
    const refresh = async () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const next = await call('payment-view', { paymentToken: id }).catch(() => null);
      if (!active) return;
      if (next) setOrder(next);
      if (!next || next.status === 'waiting') timer = setTimeout(refresh, Date.now() - started < 60000 ? 4000 : 12000);
    };
    timer = setTimeout(refresh, 4000);
    document.addEventListener('visibilitychange', refresh);
    return () => { active = false; clearTimeout(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [id, order?.sepay, order?.status]);
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); setCopyStatus('Đã sao chép.'); }
    catch { setCopyStatus('Hãy chọn thông tin để sao chép.'); }
  }
  if (order?.simulated === false) return (
    <KioskPage customer title="Thanh toán Photo Booth" variant="narrow">
      <div className="booth-preview-panel">
        <strong>{order.pack.name} · {money(order.amount)}</strong>
        <span aria-live="polite">{order.id} · {statusLabels[order.status]}</span>
        {order.payment?.qr_url && order.status === 'waiting' && <img className="booth-payment-qr" src={order.payment.qr_url} referrerPolicy="no-referrer" alt="QR chuyển khoản cho lượt chụp" />}
        {order.bank?.account && (
          <p>{order.bank.bank} · {order.bank.account} · {order.bank.holder}<br />Nội dung chuyển khoản {order.payment?.description || order.payment?.reference || order.id}</p>
        )}
        {order.payment ? <>
          <p>Hạn thanh toán {new Date(order.payment.expires_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>
          {order.status === 'waiting' && <>
            <button type="button" className="btn btn-outline" onClick={() => void copy(order.payment.account)}>Sao chép số tài khoản</button>
            <button type="button" className="btn btn-outline" onClick={() => void copy(order.payment.description || order.payment.reference)}>Sao chép nội dung chuyển khoản</button>
            <button type="button" className="btn btn-gold" disabled={busy} onClick={() => void run(async () => setOrder(await call('payment-view', { paymentToken: id })))}>Tôi đã chuyển khoản</button>
          </>}
          {copyStatus && <small role="status">{copyStatus}</small>}
          {order.status === 'authorized' && <p>Đã thanh toán. Bạn có thể tiếp tục tại buồng chụp.</p>}
          {order.status === 'payment_review' && <p>Vui lòng báo nhân viên mã phiên để đối soát khoản đã chuyển.</p>}
          <Message error={error} />
        </> : <p>Vui lòng báo nhân viên sau khi thanh toán để mở phiên chụp.</p>}
      </div>
    </KioskPage>
  );
  return <KioskPage customer title="Thanh toán thử Photo Booth" variant="narrow"
    description="Nhập số tiền mô phỏng để kiểm tra cách buồng nhận thanh toán.">
    <form className="booth-preview-panel" onSubmit={(event) => {
      event.preventDefault();
      void run(async () => setOrder(await call('simulate-payment', { paymentToken: id, amount })));
    }}>
      {order && <>
        <strong>{order.pack.name} · {money(order.amount)}</strong>
        <span>{order.id} · {statusLabels[order.status]}</span>
        {order.status === 'waiting' && <>
          <label>Số tiền chuyển thử<input type="number" value={amount} min={1} max={order.amount} required
            onChange={(event) => setAmount(event.target.value)} /></label>
          <button className="btn btn-gold" disabled={busy}>Xác nhận thanh toán thử</button>
        </>}
        {order.status === 'short' && <p>Còn thiếu {money(order.amount - order.received)}. Vui lòng gặp nhân viên.</p>}
        {order.status === 'authorized' && <p>Đã thanh toán đủ. Buồng sẽ tự mở phiên.</p>}
      </>}
      <Message error={error} />
    </form>
  </KioskPage>;
}

function PhotoShare({ id }) {
  const [photos, setPhotos] = useState([]);
  const [files, setFiles] = useState({});
  const { busy, error, run } = useTask();
  useEffect(() => {
    void run(async () => {
      const response = await fetch('/__booth/share-data/' + id, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPhotos(data);
    });
  }, [id]);
  useEffect(() => {
    if (!navigator.share || !navigator.canShare || !photos.length) return undefined;
    let current = true;
    for (const [index, url] of photos.entries()) {
      void mediaBlob(url).then((blob) => {
        const file = new File([blob], 'MYFCam-' + (index + 1) + '.' + blob.type.split('/')[1], { type: blob.type });
        if (current && navigator.canShare({ files: [file] })) setFiles((previous) => ({ ...previous, [url]: file }));
      }).catch(() => {});
    }
    return () => { current = false; };
  }, [photos]);
  return <KioskPage customer title="Ảnh Photo Booth của bạn" variant="share">
    <Message error={error} />
    <div className="booth-share-photos">
      {photos.map((url, index) => <div className="booth-preview-panel" key={url}>
        <img src={url} alt={photos.length === 1 ? 'Ảnh Photo Booth' : 'Ảnh chụp số ' + (index + 1)} />
        <button className="btn btn-gold" disabled={busy} onClick={() => void run(async () => {
          if (files[url]) {
            try { await navigator.share({ files: [files[url]] }); }
            catch (err) { if (err.name !== 'AbortError') throw err; }
            return;
          }
          download(url + '?download', 'MYFCam-' + (index + 1));
        })}><SvgIcon name="download" /> Lưu ảnh</button>
      </div>)}
    </div>
  </KioskPage>;
}

export default function PreviewApp() {
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState('');
  const [, page, id] = window.location.pathname.slice(boothBasePath.length).split('/');
  const publicPage = page === 'booth-photos' || page === 'booth-payment';
  const load = useCallback(async () => {
    try { setSetup(await call('bootstrap', {}, page === 'admins' ? 'admin' : page)); }
    catch (err) { setError(err.message); }
  }, [page]);
  useEffect(() => { if (!publicPage) void load(); }, [publicPage, load]);
  if (page === 'booth-photos') return <PhotoShare id={id} />;
  if (page === 'booth-payment') return <PaymentSimulator id={id} />;
  if (error) return <KioskPage title="Kết nối Photo Booth"><Message error={error} /></KioskPage>;
  if (!setup) return <KioskPage title="Đang mở Photo Booth…" />;
  if (!setup.activated || page === 'activate-booth') {
    const hosted = Boolean(import.meta.env.VITE_BOOTH_STOREFRONT_URL);
    if (setup.activated && !hosted) return <KioskPage title="Photo Booth đã kết nối"><a href="/booth">Mở buồng chụp</a></KioskPage>;
    return <Activation frames={setup.frames || []} onActivated={page === 'activate-booth'
      ? () => window.location.assign(boothPage('/admins?section=machines')) : load} />;
  }
  if (page === 'admins') return <Operator role="admin" setup={setup} />;
  if (page === 'employee') return <Operator role="employee" setup={setup} />;
  return <Booth setup={setup} />;
}
