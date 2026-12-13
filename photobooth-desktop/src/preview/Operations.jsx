import { useCallback, useEffect, useRef, useState } from 'react';
import SvgIcon from '../components/SvgIcon';
import { call, money, statusLabels } from './client';

export const operationTabs = [
  { id: 'sessions', icon: 'camera', label: 'Phiên chụp', description: 'Nhận tiền, mở buồng và theo dõi từng phiên.' },
  { id: 'packages', icon: 'image', label: 'Gói chụp', description: 'Đặt giá, số ảnh, bản in và khung cho từng gói.' },
  { id: 'payments', icon: 'qr', label: 'QR thanh toán', description: 'Quản lý tài khoản nhận tiền của cửa hàng.' },
  { id: 'machines', icon: 'sliders', label: 'Máy chụp', description: 'Đăng ký buồng mới và theo dõi buồng đang hoạt động.' },
];

const emptyPack = { name: '', price: '', prints: 1, captureCount: 4, extraPrice: 10000, tags: [], frames: [], active: true };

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

function ConfirmDialog({
  title,
  question,
  note,
  icon = 'alert',
  confirmLabel = 'Xác nhận',
  pendingLabel = 'Đang xử lý…',
  danger = false,
  action,
  onClose,
}) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, []);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      if ((await action()) !== false) onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="dash-dialog ops-share-dialog ops-confirm-dialog"
      aria-labelledby="ops-confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current && !busy) onClose();
      }}
    >
      <div className={`ops-confirm-symbol${danger ? ' is-danger' : ''}`}>
        <SvgIcon name={icon} size={22} />
      </div>
      <h2 id="ops-confirm-title">{title}</h2>
      <p className="ops-confirm-question">{question}</p>
      {note && <p className="dash-muted ops-confirm-note">{note}</p>}
      <div className="ops-confirm-actions">
        <button type="button" className="dash-button secondary" disabled={busy} onClick={onClose}>
          Hủy
        </button>
        <button
          type="button"
          className={`dash-button ${danger ? 'danger' : 'primary'}`}
          disabled={busy}
          onClick={() => void confirm()}
        >
          {busy ? pendingLabel : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

export default function Operations({ tab, onExpired }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const activeLoad = useRef(null);
  const activeAction = useRef(false);

  const load = useCallback(async (replace = false) => {
    if (activeLoad.current && !replace) return;
    const request = Symbol();
    activeLoad.current = request;
    setLoading(true);
    try {
      const result = await call('operations', {}, 'admin');
      if (activeLoad.current !== request) return;
      setData(result);
      setLoadError('');
    } catch (err) {
      if (activeLoad.current !== request) return;
      if (err.status === 401) onExpired();
      else setLoadError(err.status ? err.message : 'Không tải được dữ liệu Photo Booth. Hãy kiểm tra mạng và thử lại.');
    } finally {
      if (activeLoad.current === request) {
        activeLoad.current = null;
        setLoading(false);
      }
    }
  }, [onExpired]);

  useEffect(() => {
    void load();
    const interval = setInterval(load, 2500);
    return () => {
      clearInterval(interval);
      activeLoad.current = null;
    };
  }, [load]);

  async function run(action, payload, success = 'Đã lưu thay đổi.') {
    if (activeAction.current) return null;
    activeAction.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await call(action, payload, 'admin');
      if (success) setMessage(success);
      await load(true);
      return result;
    } catch (err) {
      setError(err.message);
      if (err.status === 401) onExpired();
      return null;
    } finally {
      activeAction.current = false;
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
      {loadError && (
        <div className="ops-feedback">
          <p className="dash-text-red" role="alert">{loadError}</p>
          <button type="button" className="dash-button secondary" disabled={loading} onClick={() => void load()}>
            {loading ? 'Đang thử lại…' : 'Thử lại'}
          </button>
        </div>
      )}
      {error && <p className="dash-text-red ops-feedback" role="alert">{error}</p>}
      {message && <p className="dash-text-green ops-feedback" role="status">{message}</p>}
      {!data && !loadError && <p role="status">Đang tải dữ liệu...</p>}
      {data && (
        <>
          {tab === 'sessions' && <Sessions data={data} run={run} busy={busy} />}
          {tab === 'packages' && <Packages data={data} run={run} busy={busy} />}
          {tab === 'payments' && (data.sepaySettingsUrl ? (
            <div className="ops-form">
              <p>Thiết lập tài khoản nhận tiền, khóa HMAC và đối soát giao dịch trong tài khoản MYFCam của chủ booth.</p>
              <a className="btn btn-gold" href={data.sepaySettingsUrl} target="_blank" rel="noreferrer">Cài đặt thanh toán SePay</a>
            </div>
          ) : <BankSettings bank={data.bank} run={run} busy={busy} />)}
          {tab === 'machines' && <Machines machines={data.machines} run={run} busy={busy} />}
        </>
      )}
    </div>
  );
}

function Sessions({ data, run, busy }) {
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
                {['short', 'authorized'].includes(order.status) && idle.length > 0 && (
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
                  onClick={async () => { setShare(await run('share-order', { id: order.id }, '')); }}>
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
  const [confirmDialog, setConfirmDialog] = useState(null);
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
            <button
              type="button"
              className="dash-button danger"
              disabled={busy}
              onClick={() =>
                setConfirmDialog({
                  title: 'Gỡ gói chụp',
                  question: `Gỡ gói "${pack.name}" khỏi danh sách?`,
                  note: 'Gói chụp này sẽ không còn hiển thị tại buồng chụp.',
                  icon: 'trash',
                  confirmLabel: 'Xác nhận gỡ',
                  pendingLabel: 'Đang gỡ…',
                  danger: true,
                  action: async () => Boolean(await run('delete-package', { id: pack.id })),
                })
              }
            >
              Gỡ
            </button>
          </>}
        </List>
      </Panel>
      {confirmDialog && <ConfirmDialog {...confirmDialog} onClose={() => setConfirmDialog(null)} />}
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
      ? 'Chủ cửa hàng xác nhận tiền đã nhận trong mục Phiên chụp.' : 'QR bản thử mở trang mô phỏng và hết hạn sau 5 phút.'}</p>
  </Panel>;
}

function Machines({ machines, run, busy }) {
  const [draft, setDraft] = useState({ name: '' });
  const [visibleCode, setVisibleCode] = useState(null);
  const [issuedAccess, setIssuedAccess] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  async function performIssueAccess(machine) {
    setIssuedAccess(null);
    const result = await run('issue-machine-access', { id: machine.id }, '');
    if (result) setIssuedAccess({ name: machine.name, token: result.accessToken });
    return Boolean(result);
  }

  function issueAccess(machine) {
    if (machine.accessIssued) {
      setConfirmDialog({
        title: 'Cấp lại access token',
        question: `Cấp access token mới cho ${machine.name}?`,
        note: 'Access token cũ sẽ mất hiệu lực ngay lập tức sau khi cấp token mới.',
        icon: 'key',
        confirmLabel: 'Cấp lại token',
        pendingLabel: 'Đang cấp…',
        danger: true,
        action: () => performIssueAccess(machine),
      });
      return;
    }
    void performIssueAccess(machine);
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
                {machine.paired && (
                  <button
                    type="button"
                    className="dash-button secondary"
                    disabled={busy}
                    onClick={() =>
                      setConfirmDialog({
                        title: 'Ghép máy mới',
                        question: `Hủy ghép nối máy hiện tại của ${machine.name}?`,
                        note: 'Buồng sẽ ngắt kết nối máy hiện tại và tạo mã ghép nối 6 số mới.',
                        icon: 'refresh',
                        confirmLabel: 'Hủy ghép & tạo mã mới',
                        pendingLabel: 'Đang đặt lại…',
                        danger: true,
                        action: async () =>
                          Boolean(await run('machine', { ...machine, reset: true })),
                      })
                    }
                  >
                    Ghép máy mới
                  </button>
                )}
                <button
                  type="button"
                  className="dash-button danger"
                  disabled={busy}
                  onClick={() =>
                    setConfirmDialog({
                      title: 'Gỡ buồng chụp',
                      question: `Gỡ "${machine.name}" khỏi danh sách?`,
                      note: 'Buồng chụp sẽ bị xóa khỏi danh sách quản lý và không thể hoàn tác.',
                      icon: 'trash',
                      confirmLabel: 'Xác nhận gỡ',
                      pendingLabel: 'Đang gỡ…',
                      danger: true,
                      action: async () => Boolean(await run('delete-machine', { id: machine.id })),
                    })
                  }
                >
                  Gỡ
                </button>
              </>}
            </div>
          </>;
        }}
      </List>
    </Panel>
    {confirmDialog && <ConfirmDialog {...confirmDialog} onClose={() => setConfirmDialog(null)} />}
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
