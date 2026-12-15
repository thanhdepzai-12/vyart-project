import { useEffect, useState } from 'react';
import { Field, Icon, Loader } from '../common/UI';
import BankInstructions from './BankInstructions';
import Pagination from '../common/Pagination';
import PinCodeInput from '../common/PinCodeInput';
import useApiResource from '../../hooks/useApiResource';
import { apiRequest } from '../../services/apiClient';
import { currency, formatDate } from '../../utils/shop';
import '../../styles/sepay.css';

const statuses = {
  waiting: 'Chờ chuyển khoản', expired: 'Đã hết hạn', received: 'Đã nhận tiền, đang cấp quyền',
  paid: 'Đã thanh toán', review: 'Cần đối soát', canceled: 'Đã hủy đơn',
};

const receiptStatuses = {
  accepted: 'Đã ghi nhận', repeat_payment: 'Khoản chuyển thêm', canceled_order: 'Chuyển tiền cho đơn đã hủy',
  outside_window: 'Ngoài thời hạn', amount_mismatch: 'Sai số tiền', requires_review: 'Cần đối soát',
};

const statusTones = {
  waiting: 'warn',
  expired: 'muted',
  received: 'info',
  paid: 'success',
  review: 'warn',
  canceled: 'danger',
};

const receiptTones = {
  accepted: 'success',
  repeat_payment: 'warn',
  canceled_order: 'danger',
  outside_window: 'muted',
  amount_mismatch: 'danger',
  requires_review: 'warn',
};

function Copy({ label, value, buttonClass }) {
  const [message, setMessage] = useState('');
  return (
    <div className="mfc-sepay-copy">
      <div className="mfc-sepay-copy-head">
        <span className="mfc-sepay-copy-label">{label}</span>
        {message && (
          <small className="mfc-sepay-copy-status" role="status">
            <Icon name="check" /> {message}
          </small>
        )}
      </div>
      <div className="mfc-sepay-copy-row">
        <code className="mfc-sepay-code">{value}</code>
        <button
          type="button"
          className={`${buttonClass} mfc-sepay-copy-btn`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setMessage('Đã sao chép.');
            } catch {
              setMessage('Hãy chọn và sao chép nội dung đang hiển thị.');
            }
          }}
        >
          <Icon name="copy" /> Sao chép {label.toLowerCase()}
        </button>
      </div>
    </div>
  );
}

function KeyAccess({ connection, visible, busy, buttonClass, formClass, onReveal, onHide }) {
  if (visible) {
    return (
      <div className="mfc-sepay-key-actions">
        <button type="button" className={buttonClass} onClick={onHide}>
          <Icon name="eye-slash" /> Ẩn khóa HMAC
        </button>
      </div>
    );
  }
  if (!connection.can_reveal_keys) return null;

  return (
    <details className="mfc-sepay-history mfc-sepay-key-disclosure">
      <summary>
        <span className="mfc-sepay-summary-main">
          <Icon name="key" /> Xem khóa HMAC
        </span>
        <Icon name="chevron-down" className="mfc-sepay-chevron" />
      </summary>
      <div className="mfc-sepay-details-body">
        <form className={`${formClass} mfc-sepay-inline-form`} onSubmit={onReveal}>
          <Field
            label="Mật khẩu VYART"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          <button className={buttonClass} disabled={busy}>
            <Icon name="lock-open" /> Hiển thị khóa
          </button>
        </form>
      </div>
    </details>
  );
}

export default function SepaySettings({ scope }) {
  const path = `/sepay/${scope}`;
  const settings = useApiResource(`${path}/settings`);
  const [view, setView] = useState(null);
  const [secret, setSecret] = useState(null);
  const [page, setPage] = useState(1);
  const [showHistory, setShowHistory] = useState(false);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const data = view ?? settings.data;
  const { active, draft } = data ?? {};
  const admin = scope === 'platform';
  const panelClass = admin ? 'mfc-sepay-block dash-panel' : 'mfc-sepay-block';
  const formClass = admin ? 'mfc-sepay-form dash-form' : 'mfc-sepay-form';
  const primaryClass = admin ? 'dash-button primary' : 'btn btn-gold';
  const secondaryClass = admin ? 'dash-button secondary' : 'btn btn-outline';
  const dangerClass = admin ? 'dash-button danger' : 'btn btn-danger';
  const connectionTone =
    active?.state === 'active' ? 'success' : active?.state === 'paused' ? 'warn' : 'muted';
  const connectionLabel =
    active?.state === 'active'
      ? 'Đã cấu hình nhận thanh toán'
      : active?.state === 'paused'
        ? 'Đã tạm dừng trên website'
        : 'Chưa cấu hình nhận thanh toán';
  const step1Done = Boolean(draft && !adding);
  const step2Done = Boolean(draft && !adding && draft.approved_at);
  const step3Done = Boolean(active?.state === 'active' && (!draft || draft.tested_at));
  const history = useApiResource(showHistory ? `${path}/orders?page=${page}` : null, {
    keepPreviousData: true,
  });

  useEffect(() => {
    if (!draft || draft.tested_at) return;
    let active = true;
    const controller = new AbortController();
    const check = async () => {
      if (document.hidden) return;
      try {
        const { data: current } = await apiRequest(`${path}/settings`, { signal: controller.signal });
        if (active) setView((previous) => {
          const version = (previous ?? data).draft?.version;
          return version === draft.version && current.draft?.version === version && current.draft.tested_at ? current : previous;
        });
      } catch { /* The manual refresh control can surface connection errors. */ }
    };
    const timer = window.setInterval(check, 5000);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [path, draft?.version, Boolean(draft?.tested_at)]);

  async function change(action, body) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await apiRequest(`${path}/settings/${action}`, { method: 'POST', body });
      if (action === 'propose' || action === 'reveal-keys') {
        setSecret({ live: response.data.secret, test: response.data.test_secret, version: response.data.connection.version });
        if (action === 'propose') {
          setView({ ...data, draft: response.data.connection });
          setAdding(false);
          setCode('');
        }
      } else {
        setView(response.data);
        if (action === 'send-email-code') setEmailCodeSent(true);
        if (action === 'verify-email-code') setCode('');
        if (action === 'approve' || action === 'resend') setCode('');
        if (action === 'activate' || (action === 'revoke' && secret?.version === body.version)) setSecret(null);
      }
      const labels = { 'send-email-code': 'Đã gửi mã. Hãy kiểm tra hộp thư của bạn.', 'verify-email-code': 'Email đã được xác minh.',
        propose: 'Đã tạo cấu hình. Hãy kiểm tra email để lấy mã.', resend: 'Đã yêu cầu mã mới.',
        'reveal-keys': 'Đã hiển thị khóa HMAC.',
        approve: 'Đã phê duyệt cấu hình.', activate: 'Đã bật kết nối nhận tiền.', pause: 'Đã tạm dừng tạo thanh toán mới.',
        revoke: 'Đã thu hồi khóa webhook trên MYFCam.', diagnostic: 'Đã tạo mã kiểm tra giao dịch ngân hàng.' };
      setMessage(labels[action]);
    } catch (failure) {
      setError(Object.values(failure.errors ?? {}).flat()[0] || failure.message);
    } finally { setBusy(false); }
  }

  async function refresh() {
    try {
      setError('');
      const result = await apiRequest(`${path}/settings`);
      setView(result.data);
    } catch (failure) { setError(failure.message); }
  }

  function submit(event, action, version) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (version) body.version = version;
    void change(action, body);
  }

  if (settings.loading && !data) return <Loader />;
  if (settings.error) {
    return (
      <div className="mfc-sepay-alert is-error" role="alert">
        <Icon name="circle-exclamation" />
        <span>
          {settings.error.status === 404 ? 'SePay chưa được bật trên máy chủ.' : settings.error.message}
        </span>
      </div>
    );
  }

  return (
    <div className={`mfc-sepay-settings${admin ? ' is-admin' : ''}`}>
      <section className={`${panelClass} mfc-sepay-hero`}>
        <div className="mfc-sepay-head">
          <div className="mfc-sepay-head-copy">
            <div className="mfc-sepay-title-row">
              <span className="mfc-sepay-icon-badge" aria-hidden="true">
                <Icon name="building-columns" />
              </span>
              <div>
                <h2>Kết nối SePay</h2>
                <p>
                  {scope === 'platform'
                    ? 'Nhận tiền từ đơn mua gói và sản phẩm MYFCam.'
                    : 'Nhận tiền từ các lượt chụp trong cửa hàng của bạn.'}
                </p>
              </div>
            </div>
          </div>
          <div className="mfc-sepay-badges">
            <span className={`mfc-sepay-pill is-${connectionTone}`}>
              <span className="mfc-sepay-dot" aria-hidden="true" />
              <strong>{connectionLabel}</strong>
            </span>
            {data?.mode === 'test' && (
              <span className="mfc-sepay-pill is-warn">
                <Icon name="flask" /> Chế độ thử nghiệm
              </span>
            )}
          </div>
        </div>

        {active && (
          <div className="mfc-sepay-meta-grid">
            <div className="mfc-sepay-meta-item">
              <span className="mfc-sepay-meta-label">Tài khoản thụ hưởng</span>
              <p className="mfc-sepay-meta-value">
                {active.bank} · {active.va || active.account} · {active.holder}
              </p>
            </div>
            <div className="mfc-sepay-meta-item">
              <span className="mfc-sepay-meta-label">Webhook</span>
              <small className="mfc-sepay-meta-value">
                {active.last_webhook_at
                  ? `Nhận webhook gần nhất ${formatDate(active.last_webhook_at)}`
                  : 'Chưa nhận webhook nào'}
              </small>
            </div>
            <div className="mfc-sepay-meta-item">
              <span className="mfc-sepay-meta-label">Giao dịch</span>
              <small className="mfc-sepay-meta-value">
                {active.last_transaction_at
                  ? `Ghi nhận giao dịch gần nhất ${formatDate(active.last_transaction_at)}`
                  : 'Chưa có giao dịch đối soát'}
              </small>
            </div>
          </div>
        )}

        {data?.mode === 'test' && (
          <div className="mfc-sepay-callout is-warn">
            <Icon name="triangle-exclamation" />
            <p>Chế độ thử nghiệm. Các giao dịch trong chế độ này không mở đơn thật.</p>
          </div>
        )}

        {active?.state === 'active' && (
          <div className="mfc-sepay-subbox">
            <form
              className={`${formClass} mfc-sepay-inline-form`}
              onSubmit={(event) => submit(event, 'pause', active.version)}
            >
              <Field
                label="Mật khẩu hiện tại"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
              <button className={secondaryClass} disabled={busy}>
                <Icon name="pause" /> Tạm dừng nhận đơn mới
              </button>
            </form>
            <small className="mfc-sepay-hint">
              Đơn đang chờ giữ mã và tài khoản cũ. Webhook tiếp tục nhận thông báo cho các đơn đó.
            </small>
          </div>
        )}
      </section>

      {error && (
        <p className="mfc-sepay-alert is-error mfc-sepay-error" role="alert">
          <Icon name="circle-exclamation" />
          <span>{error}</span>
        </p>
      )}
      {message && (
        <p className="mfc-sepay-alert is-success" role="status">
          <Icon name="circle-check" />
          <span>{message}</span>
        </p>
      )}

      {!data?.verified_email ? (
        <section className={panelClass}>
          <div className="mfc-sepay-head">
            <div className="mfc-sepay-head-copy">
              <h3>Xác minh email tài khoản</h3>
              <p>
                Mã xác minh sẽ được gửi tới{' '}
                <strong>{data?.verification_email || 'email của tài khoản đang đăng nhập'}</strong>.
              </p>
            </div>
            <span className="mfc-sepay-pill is-warn">
              <Icon name="envelope" /> Bắt buộc trước khi thiết lập
            </span>
          </div>
          <form
            className={`${formClass} mfc-sepay-verify-form`}
            onSubmit={(event) => submit(event, 'verify-email-code')}
          >
            <PinCodeInput
              label="Mã xác minh email 6 số"
              name="code"
              length={6}
              value={code}
              onChange={setCode}
              autoComplete="one-time-code"
              masked={false}
            />
            <div className="mfc-sepay-actions">
              <button
                type="button"
                className={secondaryClass}
                disabled={busy}
                onClick={() => void change('send-email-code', {})}
              >
                <Icon name="paper-plane" /> {emailCodeSent ? 'Gửi lại mã' : 'Gửi mã xác minh'}
              </button>
              <button className={primaryClass} disabled={busy || code.length !== 6}>
                <Icon name="shield-check" /> Xác minh email
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          {active?.can_reveal_keys && (
            <section className={panelClass}>
              <div className="mfc-sepay-head">
                <div className="mfc-sepay-head-copy">
                  <h3>Khóa webhook của kết nối hiện tại</h3>
                  <p>Sao chép URL và khóa HMAC đang áp dụng cho kết nối nhận thanh toán hiện hành.</p>
                </div>
                <span className="mfc-sepay-pill is-muted">
                  <Icon name="key" /> HMAC-SHA256
                </span>
              </div>
              {secret?.version === active.version && (
                <div className="mfc-sepay-copy-grid">
                  <Copy
                    label="URL thử"
                    key={`active-test-url-${active.version}`}
                    value={active.test_url}
                    buttonClass={secondaryClass}
                  />
                  <Copy
                    label="Khóa HMAC thử"
                    key={`active-test-key-${active.version}`}
                    value={secret.test}
                    buttonClass={secondaryClass}
                  />
                  <Copy
                    label="URL nhận đơn"
                    key={`active-url-${active.version}`}
                    value={active.webhook_url}
                    buttonClass={secondaryClass}
                  />
                  <Copy
                    label="Khóa HMAC nhận đơn"
                    key={`active-key-${active.version}`}
                    value={secret.live}
                    buttonClass={secondaryClass}
                  />
                </div>
              )}
              <KeyAccess
                key={active.version}
                connection={active}
                visible={secret?.version === active.version}
                busy={busy}
                buttonClass={secondaryClass}
                formClass={formClass}
                onReveal={(event) => submit(event, 'reveal-keys', active.version)}
                onHide={() => setSecret(null)}
              />
            </section>
          )}

          <ol className="mfc-sepay-stepper" aria-hidden="true">
            <li className={step1Done ? 'is-done' : 'is-current'}>
              <span className="mfc-sepay-step-num">
                {step1Done ? <Icon name="check" /> : '1'}
              </span>
              <span>Khai báo tài khoản</span>
            </li>
            <li className={step2Done ? 'is-done' : step1Done ? 'is-current' : ''}>
              <span className="mfc-sepay-step-num">
                {step2Done ? <Icon name="check" /> : '2'}
              </span>
              <span>Phê duyệt OTP</span>
            </li>
            <li className={step3Done ? 'is-done' : step2Done ? 'is-current' : ''}>
              <span className="mfc-sepay-step-num">
                {step3Done ? <Icon name="check" /> : '3'}
              </span>
              <span>Webhook &amp; Kích hoạt</span>
            </li>
          </ol>

          {!draft || adding ? (
            <section className={panelClass}>
              <div className="mfc-sepay-head">
                <div className="mfc-sepay-head-copy">
                  <h3>1. Khai báo tài khoản nhận tiền</h3>
                  <p>
                    Đăng nhập tài khoản SePay của bạn và liên kết ngân hàng trước khi tạo webhook.{' '}
                    <a
                      href="https://docs.sepay.vn/them-tai-khoan-ngan-hang.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Hướng dẫn liên kết ngân hàng
                    </a>
                  </p>
                </div>
                {adding && draft && (
                  <button
                    type="button"
                    className={secondaryClass}
                    disabled={busy}
                    onClick={() => setAdding(false)}
                  >
                    Quay lại cấu hình nháp
                  </button>
                )}
              </div>
              <form
                className={`${formClass} mfc-sepay-account-form`}
                onSubmit={(event) => submit(event, 'propose')}
              >
                <Field as="select" label="Ngân hàng" name="bank" defaultValue={active?.bank || ''} required>
                  <option value="" disabled>
                    Chọn ngân hàng
                  </option>
                  {data.banks?.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </Field>
                <Field
                  label="Số tài khoản ngân hàng"
                  name="account"
                  inputMode="numeric"
                  pattern="[0-9]{4,40}"
                  defaultValue={active?.account}
                  required
                />
                <Field
                  label="Tên người nhận"
                  name="holder"
                  defaultValue={active?.holder}
                  maxLength={120}
                  required
                />
                <Field
                  as="select"
                  label="Loại tài khoản ảo (VA)"
                  name="va_kind"
                  defaultValue={active?.va_kind || ''}
                >
                  <option value="">Không dùng VA</option>
                  <option value="account">VA có số tài khoản riêng</option>
                  <option value="tkp">VA theo nội dung chuyển khoản (TKP)</option>
                </Field>
                <Field
                  label="Số VA hoặc mã TKP (nếu có)"
                  name="va"
                  defaultValue={active?.va || ''}
                  pattern="[A-Za-z0-9]{1,40}"
                  maxLength={40}
                />
                <Field
                  label="Mật khẩu MYFCam hiện tại"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
                <div className="mfc-sepay-form-footer">
                  <button className={primaryClass} disabled={busy}>
                    <Icon name="arrow-right" /> Tạo cấu hình và gửi OTP
                  </button>
                </div>
              </form>
            </section>
          ) : (
            <section className={panelClass}>
              <div className="mfc-sepay-head">
                <div className="mfc-sepay-head-copy">
                  <h3>2. Phê duyệt người nhận qua email</h3>
                  <p>
                    {draft.bank} · {draft.va || draft.account} · {draft.holder}. Thông tin do chủ
                    tài khoản khai báo.
                  </p>
                </div>
                <span className={`mfc-sepay-pill ${draft.approved_at ? 'is-success' : 'is-warn'}`}>
                  <span className="mfc-sepay-dot" aria-hidden="true" />
                  {draft.approved_at ? 'Đã phê duyệt OTP' : 'Chờ xác nhận OTP'}
                </span>
              </div>
              {draft.approved_at ? (
                <div className="mfc-sepay-callout is-success">
                  <Icon name="circle-check" />
                  <p>Đã phê duyệt cấu hình bằng OTP.</p>
                </div>
              ) : (
                <form
                  className={`${formClass} mfc-sepay-verify-form`}
                  onSubmit={(event) => submit(event, 'approve', draft.version)}
                >
                  <PinCodeInput
                    label="Mã xác minh 6 số"
                    name="code"
                    length={6}
                    value={code}
                    onChange={setCode}
                    autoComplete="one-time-code"
                    masked={false}
                  />
                  <Field
                    label="Mật khẩu MYFCam hiện tại"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                  <div className="mfc-sepay-actions">
                    <button className={primaryClass} disabled={busy || code.length !== 6}>
                      <Icon name="check" /> Phê duyệt cấu hình
                    </button>
                    <button
                      className={secondaryClass}
                      type="button"
                      disabled={busy}
                      onClick={(event) => {
                        const form = event.currentTarget.form;
                        if (form.elements.password.reportValidity()) {
                          void change('resend', {
                            version: draft.version,
                            password: form.elements.password.value,
                          });
                        }
                      }}
                    >
                      <Icon name="rotate" /> Gửi lại mã
                    </button>
                  </div>
                </form>
              )}
              <div className="mfc-sepay-card-footer">
                <button
                  type="button"
                  className={secondaryClass}
                  disabled={busy}
                  onClick={() => {
                    setAdding(true);
                    setSecret(null);
                  }}
                >
                  <Icon name="pen-to-square" /> Tạo khóa mới hoặc đổi tài khoản
                </button>
              </div>
            </section>
          )}

          {draft && !adding && (
            <section className={panelClass}>
              <div className="mfc-sepay-head">
                <div className="mfc-sepay-head-copy">
                  <h3>3. Tạo và thử webhook</h3>
                  <p>
                    Trong SePay chọn đúng ngân hàng hoặc VA, sự kiện Tiền vào, JSON và HMAC-SHA256.
                    Bật gửi lại khi lỗi và bỏ qua giao dịch không có mã.{' '}
                    <a
                      href="https://developer.sepay.vn/vi/sepay-webhooks/tao-webhook"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Hướng dẫn tạo webhook
                    </a>
                  </p>
                </div>
                <span className={`mfc-sepay-pill ${draft.tested_at ? 'is-success' : 'is-warn'}`}>
                  <span className="mfc-sepay-dot" aria-hidden="true" />
                  {draft.tested_at ? 'Đã nhận thử' : 'Chờ webhook thử'}
                </span>
              </div>

              <div className="mfc-sepay-callout is-info">
                <Icon name="circle-info" />
                <p>
                  Trong Cấu trúc mã thanh toán, thêm tiền tố{' '}
                  <code className="mfc-sepay-inline-code">{draft.prefix}</code> với hậu tố{' '}
                  {draft.suffix_length} ký tự số và chữ. Nếu tiền tố đã tồn tại, kiểm tra mẫu trước
                  khi chỉnh vì nó có thể dùng chung cho nhiều webhook.{' '}
                  <a
                    href="https://developer.sepay.vn/vi/sepay-webhooks/cau-hinh-ma-thanh-toan"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Hướng dẫn cấu hình mã
                  </a>
                </p>
              </div>

              <div className="mfc-sepay-stage-box">
                <div className="mfc-sepay-stage-head">
                  <strong>Bước A · Kiểm tra đường truyền webhook</strong>
                  <span>Dùng URL và khóa thử để bấm Gửi thử trong SePay</span>
                </div>
                <div className="mfc-sepay-copy-grid">
                  <Copy
                    label="URL thử"
                    key={`test-${draft.version}`}
                    value={draft.test_url}
                    buttonClass={secondaryClass}
                  />
                  {secret?.version === draft.version && (
                    <Copy
                      label="Khóa HMAC thử"
                      key={`test-key-${draft.version}`}
                      value={secret.test}
                      buttonClass={secondaryClass}
                    />
                  )}
                </div>
                <p className="mfc-sepay-stage-note">
                  Dùng URL và khóa thử để bấm <strong>Gửi thử</strong> trong SePay. Khi đã nhận
                  được, đổi sang URL và khóa nhận đơn thật dưới đây. Kết quả thử xác nhận đường nhận
                  thông báo.
                </p>
                <div className="mfc-sepay-status-bar">
                  <p
                    className={`mfc-sepay-live-note ${draft.tested_at ? 'is-ok' : 'is-waiting'}`}
                    aria-live="polite"
                  >
                    <Icon name={draft.tested_at ? 'circle-check' : 'clock'} />
                    <span>
                      {draft.tested_at
                        ? `Đã nhận webhook kiểm tra ${formatDate(draft.tested_at)}`
                        : 'Đang chờ webhook kiểm tra từ SePay.'}
                    </span>
                  </p>
                  <button className={secondaryClass} type="button" onClick={refresh}>
                    <Icon name="rotate" /> Kiểm tra trạng thái đã nhận
                  </button>
                </div>
              </div>

              <div className="mfc-sepay-stage-box">
                <div className="mfc-sepay-stage-head">
                  <strong>Bước B · Kết nối nhận đơn thật</strong>
                  <span>Chuyển sang URL và khóa nhận đơn sau khi Gửi thử thành công</span>
                </div>
                <div className="mfc-sepay-copy-grid">
                  <Copy
                    label="URL nhận đơn"
                    key={`live-${draft.version}`}
                    value={draft.webhook_url}
                    buttonClass={secondaryClass}
                  />
                  {secret?.version === draft.version && (
                    <Copy
                      label="Khóa HMAC nhận đơn"
                      key={`live-key-${draft.version}`}
                      value={secret.live}
                      buttonClass={secondaryClass}
                    />
                  )}
                </div>
                <KeyAccess
                  key={draft.version}
                  connection={draft}
                  visible={secret?.version === draft.version}
                  busy={busy}
                  buttonClass={secondaryClass}
                  formClass={formClass}
                  onReveal={(event) => submit(event, 'reveal-keys', draft.version)}
                  onHide={() => setSecret(null)}
                />
                <small className="mfc-sepay-hint">
                  Bạn có thể dùng một kết nối cho các máy trong cùng cửa hàng. Mỗi đơn có mã riêng.
                </small>
              </div>

              {draft.approved_at && draft.tested_at && (
                <div className="mfc-sepay-activate-box">
                  <form
                    className={formClass}
                    onSubmit={(event) => submit(event, 'activate', draft.version)}
                  >
                    <label className="mfc-sepay-check">
                      <input type="checkbox" name="selected_account" value="1" required />
                      <span>
                        Tôi đã chọn đúng tài khoản và đặt URL cùng khóa nhận đơn trên SePay.
                      </span>
                    </label>
                    <div className="mfc-sepay-inline-form">
                      <Field
                        label="Mật khẩu MYFCam hiện tại"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        required
                      />
                      <button className={primaryClass} disabled={busy}>
                        <Icon name="bolt" /> Bật nhận thanh toán
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {data?.verified_email && (active?.state === 'paused' || data.retired?.length > 0) && (
        <section className={`${panelClass} mfc-sepay-danger-panel`}>
          <div className="mfc-sepay-head">
            <div className="mfc-sepay-head-copy">
              <h3>Thu hồi khóa webhook</h3>
              <p>
                Khi thu hồi, MYFCam dừng nhận thông báo cho cả các đơn cũ trên kết nối đó. Hãy đối
                soát những đơn còn chờ và tự tắt webhook tương ứng bên SePay.
              </p>
            </div>
            <span className="mfc-sepay-pill is-danger">
              <Icon name="shield-halved" /> Thao tác nhạy cảm
            </span>
          </div>
          <div className="mfc-sepay-accordion-list">
            {[...(active?.state === 'paused' ? [active] : []), ...(data.retired ?? [])].map(
              (connection) => (
                <details className="mfc-sepay-history" key={connection.version}>
                  <summary>
                    <span className="mfc-sepay-summary-main">
                      <strong>{connection.bank}</strong>
                      <span>{connection.va || connection.account}</span>
                      <code className="mfc-sepay-inline-code">{connection.version.slice(0, 8)}</code>
                    </span>
                    <Icon name="chevron-down" className="mfc-sepay-chevron" />
                  </summary>
                  <div className="mfc-sepay-details-body">
                    <form
                      className={formClass}
                      onSubmit={(event) => submit(event, 'revoke', connection.version)}
                    >
                      <label className="mfc-sepay-check">
                        <input type="checkbox" name="confirm_revoke" value="1" required />
                        <span>Tôi đã kiểm tra các đơn còn chờ trên kết nối này.</span>
                      </label>
                      <div className="mfc-sepay-inline-form">
                        <Field
                          label="Mật khẩu hiện tại"
                          name="password"
                          type="password"
                          autoComplete="current-password"
                          required
                        />
                        <button className={dangerClass} disabled={busy}>
                          <Icon name="trash-can" /> Thu hồi khóa
                        </button>
                      </div>
                    </form>
                  </div>
                </details>
              ),
            )}
          </div>
        </section>
      )}

      {active?.state === 'active' && data.mode === 'live' && (
        <section className={panelClass}>
          <div className="mfc-sepay-head">
            <div className="mfc-sepay-head-copy">
              <h3>Kiểm tra bằng giao dịch ngân hàng</h3>
              <p>
                Bạn có thể tự chuyển 10.000 ₫ vào tài khoản nhận đã khai báo. Khoản kiểm tra này
                không tính vào doanh thu hay cấp bản quyền hoặc lượt chụp.
              </p>
            </div>
            <span className="mfc-sepay-pill is-info">
              <Icon name="qrcode" /> Kiểm tra thực tế
            </span>
          </div>
          {(!data.diagnostic || ['expired', 'review'].includes(data.diagnostic.state)) && (
            <form
              className={`${formClass} mfc-sepay-inline-form`}
              onSubmit={(event) => submit(event, 'diagnostic', active.version)}
            >
              <Field
                label="Mật khẩu hiện tại"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
              <button className={secondaryClass} disabled={busy}>
                <Icon name="qrcode" /> Tạo mã kiểm tra 10.000 ₫
              </button>
            </form>
          )}
          {data.diagnostic && (
            <div className="mfc-sepay-diagnostic-box">
              <BankInstructions
                data={data.diagnostic}
                path={`${path}/diagnostic/${data.diagnostic.reference}`}
              />
            </div>
          )}
        </section>
      )}

      <section className={panelClass}>
        <div className="mfc-sepay-head">
          <div className="mfc-sepay-head-copy">
            <h3>Đối soát thanh toán</h3>
            <p>
              MYFCam hiển thị các khoản nhận được cho đơn có mã khớp. Với khoản chuyển sai hoặc
              thiếu mã, hãy kiểm tra trực tiếp trong SePay hoặc ngân hàng.
            </p>
          </div>
          <button
            className={secondaryClass}
            type="button"
            aria-expanded={showHistory}
            onClick={() => setShowHistory(!showHistory)}
          >
            <Icon name={showHistory ? 'chevron-up' : 'list-check'} />{' '}
            {showHistory ? 'Ẩn danh sách' : 'Xem đơn thanh toán'}
          </button>
        </div>

        {showHistory &&
          (history.loading ? (
            <Loader />
          ) : history.error ? (
            <p className="mfc-sepay-alert is-error" role="alert">
              <Icon name="circle-exclamation" />
              <span>{history.error.message}</span>
            </p>
          ) : (
            <div
              className={`mfc-sepay-orders-wrap${history.refreshing ? ' dash-refreshing' : ''}`}
              aria-busy={history.refreshing || undefined}
            >
              {history.data?.length === 0 ? (
                <div className="mfc-sepay-empty">
                  <Icon name="receipt" />
                  <p>Chưa có đơn thanh toán.</p>
                </div>
              ) : (
                <div className="mfc-sepay-accordion-list">
                  {(history.data ?? []).map((order) => (
                    <details key={order.reference} className="mfc-sepay-history">
                      <summary>
                        <span className="mfc-sepay-summary-main">
                          <code className="mfc-sepay-inline-code">{order.reference}</code>
                          <strong>{order.label}</strong>
                        </span>
                        <span className="mfc-sepay-summary-aside">
                          <span className="mfc-sepay-amount">{currency(order.amount)}</span>
                          <span
                            className={`mfc-sepay-pill is-${statusTones[order.state] || 'muted'}`}
                          >
                            {statuses[order.state]}
                          </span>
                          <Icon name="chevron-down" className="mfc-sepay-chevron" />
                        </span>
                      </summary>
                      <div className="mfc-sepay-details-body">
                        <p className="mfc-sepay-order-meta">
                          {currency(order.amount)} theo đơn · {currency(order.received_total)} từ{' '}
                          {order.receipt_count} giao dịch · {formatDate(order.created_at)}
                        </p>
                        {order.receipts?.length > 0 && (
                          <div className="mfc-sepay-receipts">
                            {order.receipts.map((receipt) => (
                              <div className="mfc-sepay-receipt-row" key={receipt.transaction_id}>
                                <span className="mfc-sepay-receipt-ref">
                                  <code>{receipt.reference || receipt.transaction_id}</code>
                                  <small>{formatDate(receipt.transferred_at)}</small>
                                </span>
                                <span className="mfc-sepay-receipt-right">
                                  <strong>{currency(receipt.amount)}</strong>
                                  <span
                                    className={`mfc-sepay-pill is-${receiptTones[receipt.status] || 'muted'}`}
                                  >
                                    {receiptStatuses[receipt.status]}
                                  </span>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {order.receipt_count > 10 && (
                          <small className="mfc-sepay-hint">Hiển thị 10 khoản chuyển gần nhất.</small>
                        )}
                      </div>
                    </details>
                  ))}
                </div>
              )}
              <Pagination admin={scope === 'platform'} meta={history.meta} onChange={setPage} />
            </div>
          ))}
      </section>
    </div>
  );
}
