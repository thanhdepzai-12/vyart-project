import { useCallback, useEffect, useRef, useState } from 'react';
import SvgIcon from '../components/SvgIcon';
import PinCodeInput from '../components/PinCodeInput';
import { call, money, statusLabels } from './client';

export const operationTabs = [
  { id: 'sessions', icon: 'camera', label: 'Phiên chụp', description: 'Nhận tiền, mở buồng và theo dõi từng phiên.' },
  { id: 'packages', icon: 'image', label: 'Gói chụp', description: 'Đặt giá, số ảnh, bản in và khung cho từng gói.' },
  { id: 'payments', icon: 'qr', label: 'QR thanh toán', description: 'Quản lý tài khoản nhận tiền của cửa hàng.' },
  { id: 'employees', icon: 'user', label: 'Nhân viên', description: 'Cấp PIN và quản lý quyền mở ca làm việc.' },
  { id: 'machines', icon: 'sliders', label: 'Máy chụp', description: 'Đăng ký buồng mới và theo dõi buồng đang hoạt động.' },
];

const emptyPack = { name: '', price: '', prints: 1, captureCount: 4, extraPrice: 10000, tags: [], frames: [], active: true };
const emptyWorker = { name: '', phone: '', pin: '', active: true };

function Field({ label, ...props }) {
  return <label className="dash-field"><span>{label}</span><input {...props} /></label>;
}

function Choice({ label, children, ...props }) {
  return <label className="dash-field"><span>{label}</span><select {...props}>{children}</select></label>;
}

function Panel({ title, children, ...props }) {
  return <section className="dash-panel ops-panel" {...props}><h2>{title}</h2>{children}</section>;
}

function FormActions({ busy, editing, reset, label = 'Lưu' }) {
  return <div className="dash-header-actions">
    <button className="dash-button primary" disabled={busy}>{label}</button>
    {editing && <button type="button" className="dash-button secondary" onClick={reset}>Hủy sửa</button>}
  </div>;
}

function List({ items, empty, children }) {
  return items.length ? <ul className="ops-list">{items.map((item) => <li key={item.id}>{children(item)}</li>)}</ul>
    : <p className="dash-muted ops-empty">{empty}</p>;
}

function CodeVisibilityButton({ expanded, controls, label, name, disabled, onClick }) {
  const action = `${expanded ? 'Ẩn' : 'Xem'} ${label}`;
  return (
    <button type="button" className="dash-button secondary ops-code-toggle" disabled={disabled}
      aria-expanded={expanded} aria-controls={controls} aria-label={`${action} của ${name}`}
      title={action} onClick={onClick}>
      <SvgIcon name={expanded ? 'eye-off' : 'eye'} size={18} />
    </button>
  );
}

function ShareDialog({ share, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="dash-dialog ops-share-dialog" aria-labelledby="ops-share-title" onCancel={onClose}>
      <h2 id="ops-share-title">QR tải ảnh</h2>
      <div className="ops-qr">
        <img src={share.qrDataUrl} alt="Mã QR tải ảnh" />
        <a className="dash-button secondary" href={share.shareUrl} target="_blank" rel="noreferrer">Mở trang tải ảnh</a>
        <button type="button" className="dash-button primary" onClick={onClose}>Đóng mã</button>
      </div>
    </dialog>
  );
}

export default function Operations({ tab, role, onExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await call('operations', {}, role));
    } catch (err) {
      if (err.status === 401) onExpired();
      else setError(err.message);
    }
  }, [role, onExpired]);

  useEffect(() => {
    void load();
    const interval = setInterval(load, 2500);
    return () => clearInterval(interval);
  }, [load]);

  async function run(action, payload, success = 'Đã lưu thay đổi.') {
    if (busy) return null;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await call(action, payload, role);
      if (success) setMessage(success);
      await load();
      return result;
    } catch (err) {
      setError(err.message);
      if (err.status === 401) onExpired();
      return null;
    } finally {
      setBusy(false);
    }
  }

  const title = operationTabs.find((item) => item.id === tab);
  return (
    <div className="dash-content booth-ops">
      <header className="dash-page-header ops-page-head" data-enter><div>
        <h1>{title?.label || 'Phiên chụp'}</h1>
        <p className="dash-muted">{title?.description}</p>
      </div></header>
      {error && <p className="dash-text-red ops-feedback" role="alert">{error}</p>}
      {message && <p className="dash-text-green ops-feedback" role="status">{message}</p>}
      {!data ? <p role="status">Đang tải dữ liệu...</p> : (
        <>
          {tab === 'sessions' && <Sessions data={data} run={run} busy={busy} role={role} />}
          {tab === 'packages' && <Packages data={data} run={run} busy={busy} />}
          {tab === 'payments' && (data.sepaySettingsUrl ? (
            <div className="ops-form">
              <p>Thiết lập tài khoản nhận tiền, khóa HMAC và đối soát giao dịch trong tài khoản MYFCam của chủ booth.</p>
              <a className="btn btn-gold" href={data.sepaySettingsUrl} target="_blank" rel="noreferrer">Cài đặt thanh toán SePay</a>
            </div>
          ) : <BankSettings bank={data.bank} run={run} busy={busy} />)}
          {tab === 'employees' && <Employees employees={data.employees} run={run} busy={busy} />}
          {tab === 'machines' && <Machines machines={data.machines} run={run} busy={busy} />}
        </>
      )}
    </div>
  );
}

function Sessions({ data, run, busy, role }) {
  const [machineId, setMachineId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [extraPrints, setExtraPrints] = useState(0);
  const [share, setShare] = useState(null);
  const [move, setMove] = useState(null);
  const [filter, setFilter] = useState('all');
  const idle = data.machines.filter((machine) => machine.paired && !machine.order);
  const packages = data.packages.filter((pack) => pack.active);
  const selected = packages.find((pack) => pack.id === packageId);
  const total = selected ? selected.price + extraPrints * selected.extraPrice : 0;
  const canTransfer = role === 'admin';
  const pending = data.orders.filter((order) => order.status === 'short');
  const shownOrders = filter === 'all' ? data.orders : pending;

  return (
    <>
      <div className="ops-session-layout">
      <Panel title="Mở buồng bằng tiền mặt">
        <form className="ops-form" onSubmit={async (event) => {
          event.preventDefault();
          if (await run('cash-open', { machineId, packageId, extraPrints }, 'Đã nhận tiền và mở phiên chụp.')) {
            setMachineId('');
            setExtraPrints(0);
          }
        }}>
          <Choice label="Buồng chụp" value={machineId} onChange={(event) => setMachineId(event.target.value)} required>
            <option value="">Chọn buồng</option>
            {idle.map((machine) => <option key={machine.id} value={machine.id}>{machine.name}{machine.online ? '' : ' (ngoại tuyến)'}</option>)}
          </Choice>
          <Choice label="Gói chụp" value={packageId} onChange={(event) => { setPackageId(event.target.value); setExtraPrints(0); }} required>
            <option value="">Chọn gói</option>
            {packages.map((pack) => <option key={pack.id} value={pack.id}>{pack.name} · {money(pack.price)}</option>)}
          </Choice>
          <Field label="Bản in thêm" type="number" min={0} max={9} value={extraPrints}
            disabled={!selected?.extraPrice} onChange={(event) => setExtraPrints(Number(event.target.value))} />
          <div className="ops-cash-total"><span>Tổng tiền</span><strong>{selected ? money(total) : '—'}</strong></div>
          <button className="dash-button primary" disabled={busy || !selected || !idle.some((machine) => machine.id === machineId)}>
            <SvgIcon name="camera" size={16} /> Nhận tiền và mở buồng
          </button>
        </form>
        {idle.length === 0 && <p className="dash-muted ops-cash-note">Hiện chưa có buồng trống đã ghép nối.</p>}
      </Panel>
      <Panel title="Phiên gần đây">
        <div className="ops-queue-filters" role="group" aria-label="Lọc phiên chụp">
          <button type="button" className="dash-button secondary" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tất cả</button>
          <button type="button" className="dash-button secondary" aria-pressed={filter === 'short'} onClick={() => setFilter('short')}>
            Thiếu tiền <span>{pending.length}</span>
          </button>
        </div>
        <List items={shownOrders} empty={filter === 'short' ? 'Không có phiên thiếu tiền.' : 'Chưa có phiên chụp.'}>
          {(order) => {
            const machine = data.machines.find((item) => item.id === order.machineId);
            return <>
              <div>
                <strong>{order.pack.name} · {machine?.name || 'Buồng đã gỡ'}</strong>
                <small>{order.id} · {money(order.received)} / {money(order.amount)} · {order.printCount} bản</small>
              </div>
              <span className="dash-badge ops-order-status" data-status={order.status}>{statusLabels[order.status]}</span>
              <div className="dash-header-actions">
                {data.manualPayment && !order.sepay && order.status === 'waiting' && (
                  <button className="dash-button primary" disabled={busy}
                    onClick={() => run('confirm-payment', { id: order.id }, 'Đã xác nhận thanh toán và mở buồng.')}>
                    Đã nhận {money(order.amount)}
                  </button>
                )}
                {order.status === 'short' && <button className="dash-button primary" disabled={busy}
                  onClick={() => run('cash-remainder', { id: order.id }, 'Đã nhận tiền còn thiếu và mở buồng.')}>
                  Đã nhận thêm {money(order.amount - order.received)}
                </button>}
                {canTransfer && ['short', 'authorized'].includes(order.status) && idle.length > 0 && (
                  move?.id === order.id
                    ? <form className="ops-form" onSubmit={async (event) => {
                        event.preventDefault();
                        if (await run('move-order', move, 'Đã chuyển phiên sang buồng mới.')) setMove(null);
                      }}>
                        <Choice label="Buồng đích" required value={move.machineId} onChange={(event) => setMove({ ...move, machineId: event.target.value })}>
                          <option value="">Chọn buồng</option>
                          {idle.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </Choice>
                        <button className="dash-button secondary" disabled={busy}>Chuyển</button>
                      </form>
                    : <button className="dash-button secondary" onClick={() => setMove({ id: order.id, machineId: '' })}>Đổi buồng</button>
                )}
                {order.canShare && <button className="dash-button secondary" disabled={busy}
                  onClick={async () => { setShare(await run('staff-share', { id: order.id }, '')); }}>
                  <SvgIcon name="qr" /> QR tải ảnh
                </button>}
              </div>
            </>;
          }}
        </List>
      </Panel>
      </div>
      {share && <ShareDialog share={share} onClose={() => setShare(null)} />}
    </>
  );
}

function Packages({ data, run, busy }) {
  const [draft, setDraft] = useState(emptyPack);
  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const toggle = (key, id) => update(key, draft[key].includes(id) ? draft[key].filter((item) => item !== id) : [...draft[key], id]);
  const selected = data.frames.filter((frame) => draft.frames.includes(frame.frameKey) || draft.tags.includes(frame.categoryKey));

  return (
    <div className="ops-split">
      <Panel title={draft.id ? 'Sửa gói chụp' : 'Tạo gói chụp'}>
        <form className="ops-form" onSubmit={async (event) => {
          event.preventDefault();
          if (await run('save-package', draft)) setDraft(emptyPack);
        }}>
          <Field label="Tên gói" value={draft.name} required onChange={(event) => update('name', event.target.value)} />
          <Field label="Giá gói (đ)" type="number" min={1000} required value={draft.price} onChange={(event) => update('price', event.target.value)} />
          <Field label="Số ảnh được chụp" type="number" min={1} max={12} required value={draft.captureCount} onChange={(event) => update('captureCount', event.target.value)} />
          <Field label="Bản in có sẵn" type="number" min={1} max={9} required value={draft.prints} onChange={(event) => update('prints', event.target.value)} />
          <Field label="Giá mỗi bản in thêm (đ)" type="number" min={0} required value={draft.extraPrice} onChange={(event) => update('extraPrice', event.target.value)} />
          <label className="ops-check"><input type="checkbox" checked={draft.active} onChange={(event) => update('active', event.target.checked)} />Hiển thị tại buồng</label>
          <fieldset className="ops-choices"><legend>Chọn toàn bộ khung theo tag</legend>
            {data.categories.map((tag) => <label key={tag.id} className="ops-check">
              <input type="checkbox" checked={draft.tags.includes(tag.id)} onChange={() => toggle('tags', tag.id)} />{tag.name}
            </label>)}
          </fieldset>
          <fieldset className="ops-choices"><legend>Thêm khung cụ thể</legend>
            {data.frames.map((frame) => {
              const inTag = draft.tags.includes(frame.categoryKey);
              return <label key={frame.frameKey} className="ops-check">
                <input type="checkbox" checked={inTag || draft.frames.includes(frame.frameKey)} disabled={inTag}
                  onChange={() => toggle('frames', frame.frameKey)} />{frame.name}
              </label>;
            })}
          </fieldset>
          <p className="dash-muted">{selected.filter((frame) => frame.visible !== false && frame.photo_count <= draft.captureCount).length} khung đủ điều kiện trong gói</p>
          <FormActions busy={busy} editing={draft.id} reset={() => setDraft(emptyPack)} label="Lưu gói chụp" />
        </form>
      </Panel>
      <Panel title="Danh sách gói">
        <List items={data.packages} empty="Chưa có gói chụp.">
          {(pack) => <>
            <div><strong>{pack.name}</strong><small>{money(pack.price)} · {pack.captureCount} ảnh · {pack.prints} bản in</small></div>
            <button className="dash-button secondary" onClick={() => setDraft(pack)}>Sửa</button>
            <button className="dash-button danger" disabled={busy}
              onClick={() => window.confirm('Gỡ gói ' + pack.name + ' khỏi danh sách?') && run('delete-package', { id: pack.id })}>Gỡ</button>
          </>}
        </List>
      </Panel>
    </div>
  );
}

function BankSettings({ bank, run, busy }) {
  const [draft, setDraft] = useState(bank);
  return <Panel title="Tài khoản nhận tiền">
    <form className="ops-form" onSubmit={(event) => { event.preventDefault(); void run('bank', draft); }}>
      <Field label="Ngân hàng" required value={draft.bank} onChange={(event) => setDraft({ ...draft, bank: event.target.value })} />
      <Field label="Số tài khoản" inputMode="numeric" required value={draft.account} onChange={(event) => setDraft({ ...draft, account: event.target.value })} />
      <Field label="Chủ tài khoản" required value={draft.holder} onChange={(event) => setDraft({ ...draft, holder: event.target.value })} />
      <FormActions busy={busy} label="Lưu cấu hình QR" />
    </form>
    <p className="dash-muted ops-cash-note">{import.meta.env.VITE_BOOTH_STOREFRONT_URL
      ? 'Nhân viên xác nhận tiền đã nhận trong mục Phiên chụp.' : 'QR bản thử mở trang mô phỏng và hết hạn sau 5 phút.'}</p>
  </Panel>;
}

function Employees({ employees, run, busy }) {
  const [draft, setDraft] = useState(emptyWorker);
  const [visiblePin, setVisiblePin] = useState(null);

  async function togglePin(id) {
    const wasVisible = visiblePin?.id === id;
    setVisiblePin(null);
    if (wasVisible) return;
    const result = await run('employee-pin', { id }, '');
    if (result) setVisiblePin({ id, pin: result.pin });
  }

  return <div className="ops-split">
    <Panel title={draft.id ? 'Sửa thông tin nhân viên' : 'Cấp mã cho nhân viên'}>
      <form className="ops-form" onSubmit={async (event) => {
        event.preventDefault();
        if (await run('employee', draft)) {
          setVisiblePin(null);
          setDraft(emptyWorker);
        }
      }}>
        <Field label="Họ và tên" required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        <Field label="Số điện thoại" type="tel" required value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
        <PinCodeInput className="ops-pin-field" label={draft.id ? 'PIN mới (để trống để giữ mã hiện tại)' : 'PIN nhân viên · 4 số'}
          required={!draft.id} value={draft.pin} onChange={(pin) => setDraft({ ...draft, pin })} />
        <label className="ops-check"><input type="checkbox" checked={draft.active}
          onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />Cho phép đăng nhập</label>
        <FormActions busy={busy} editing={draft.id} reset={() => setDraft(emptyWorker)} label="Lưu nhân viên" />
      </form>
    </Panel>
    <Panel title="Danh sách nhân viên">
      <List items={employees} empty="Chưa cấp mã nhân viên.">
        {(employee) => {
          const expanded = visiblePin?.id === employee.id;
          return <>
            <div><strong>{employee.name}</strong><small>{employee.phone} · {employee.active ? 'Đang hoạt động' : 'Đã khóa'}</small>
              <div id={`employee-pin-${employee.id}`} aria-live="polite">
                {expanded && (visiblePin.pin
                  ? <small>PIN <code className="ops-visible-code">{visiblePin.pin}</code></small>
                  : <small>Chọn Sửa để đặt PIN mới rồi xem lại.</small>)}
              </div>
            </div>
            <div className="ops-list-actions">
              <CodeVisibilityButton expanded={expanded} controls={`employee-pin-${employee.id}`}
                label="PIN" name={employee.name} disabled={busy} onClick={() => void togglePin(employee.id)} />
              <button type="button" className="dash-button secondary" disabled={busy} onClick={() => {
                setVisiblePin(null);
                setDraft({ ...employee, pin: '' });
              }}>Sửa</button>
              <button type="button" className="dash-button danger" disabled={busy}
                onClick={() => {
                  if (!window.confirm('Gỡ quyền của ' + employee.name + '?')) return;
                  setVisiblePin(null);
                  void run('delete-employee', { id: employee.id });
                }}>Gỡ</button>
            </div>
          </>;
        }}
      </List>
    </Panel>
  </div>;
}

function Machines({ machines, run, busy }) {
  const [draft, setDraft] = useState({ name: '' });
  const [visibleCode, setVisibleCode] = useState(null);
  const [issuedAccess, setIssuedAccess] = useState(null);

  async function issueAccess(machine) {
    if (machine.accessIssued && !window.confirm('Cấp access token mới sẽ làm token trước mất hiệu lực. Tiếp tục?')) return;
    setIssuedAccess(null);
    const result = await run('issue-machine-access', { id: machine.id }, '');
    if (result) setIssuedAccess({ name: machine.name, token: result.accessToken });
  }

  return <div className="ops-split">
    <Panel title={draft.id ? 'Đổi tên buồng' : 'Đăng ký máy chụp'}>
      <form className="ops-form" onSubmit={async (event) => {
        event.preventDefault();
        if (await run('machine', draft)) setDraft({ name: '' });
      }}>
        <Field label="Tên buồng" required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        <FormActions busy={busy} editing={draft.id} reset={() => setDraft({ name: '' })} label={draft.id ? 'Lưu tên' : 'Tạo mã ghép nối'} />
      </form>
    </Panel>
    <Panel title="Tình trạng các buồng">
      <p className="dash-muted">Cấp access token cho từng buồng, sau đó dùng mã ghép nối 6 số trong ứng dụng.</p>
      <List items={machines} empty="Chưa có buồng chụp.">
        {(machine) => {
          const expanded = Boolean(machine.pairCode && visibleCode?.id === machine.id && visibleCode.code === machine.pairCode);
          const codeId = `machine-code-${machine.id}`;
          return <>
            <div>
              <strong>{machine.name}</strong>
              <small>{machine.online ? 'Online' : 'Ngoại tuyến'} · {machine.status ? statusLabels[machine.status] : 'Buồng trống'}</small>
              {machine.order && <small>Phiên {machine.order}</small>}
              {machine.pairCode && <div id={codeId} aria-live="polite">
                {expanded && <small>Mã ghép nối <code className="ops-visible-code">{machine.pairCode}</code></small>}
              </div>}
            </div>
            <div className="ops-list-actions">
              {machine.pairCode && <CodeVisibilityButton expanded={expanded} controls={codeId}
                label="mã ghép nối" name={machine.name} onClick={() => setVisibleCode(expanded ? null : { id: machine.id, code: machine.pairCode })} />}
              {machine.pairCode && <button type="button" className="dash-button secondary" disabled={busy}
                onClick={() => void issueAccess(machine)}>
                <SvgIcon name="key" size={16} />{machine.accessIssued ? 'Cấp lại token' : 'Cấp access token'}
              </button>}
              <button className="dash-button secondary" onClick={() => setDraft({ id: machine.id, name: machine.name })}>Đổi tên</button>
              {!machine.order && <>
                {machine.paired && <button className="dash-button secondary" disabled={busy}
                  onClick={() => window.confirm('Hủy ghép nối máy hiện tại để cấp mã mới?') && run('machine', { ...machine, reset: true })}>Ghép máy mới</button>}
                <button className="dash-button danger" disabled={busy}
                  onClick={() => window.confirm('Gỡ ' + machine.name + ' khỏi danh sách?') && run('delete-machine', { id: machine.id })}>Gỡ</button>
              </>}
            </div>
          </>;
        }}
      </List>
    </Panel>
    {issuedAccess && <MachineAccessDialog access={issuedAccess} onClose={() => setIssuedAccess(null)} />}
  </div>;
}

function MachineAccessDialog({ access, onClose }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const [copyNote, setCopyNote] = useState('');
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function copyAccess() {
    try {
      await navigator.clipboard.writeText(access.token);
      setCopyNote('Đã sao chép access token.');
    } catch {
      input.current.focus();
      input.current.select();
      setCopyNote('Nhấn Ctrl + C để sao chép.');
    }
  }

  return (
    <dialog ref={dialog} className="dash-dialog ops-share-dialog" aria-labelledby="machine-token-title" onCancel={onClose}>
      <h2 id="machine-token-title">Access token của {access.name}</h2>
      <p className="dash-muted">Dán token này vào app v4 trước khi nhập mã ghép nối. Token chỉ hiện trong hộp này.</p>
      <div className="dash-field">
        <label htmlFor="issued-machine-token">Access token</label>
        <input ref={input} id="issued-machine-token" value={access.token} readOnly spellCheck={false} />
      </div>
      {copyNote && <p role="status">{copyNote}</p>}
      <div className="ops-list-actions">
        <button type="button" className="dash-button primary" onClick={() => void copyAccess()}>Sao chép token</button>
        <button type="button" className="dash-button secondary" onClick={onClose}>Đóng</button>
      </div>
    </dialog>
  );
}
