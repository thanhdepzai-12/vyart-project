import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { statuses } from '../../utils/shop';

const openOverlays = [];

export function Icon({ name, className = '', ...props }) {
  const classes = ['fa-solid', `fa-${name}`, className].filter(Boolean).join(' ');
  return <i className={classes} aria-hidden="true" {...props} />;
}
export function Loader({ text = 'Đang tải dữ liệu…' }) {
  return (
    <div className="loader-box" role="status">
      <div className="loader-spinner" />
      {text}
    </div>
  );
}
export function Empty({ children }) {
  return <div className="empty-state muted-text">{children}</div>;
}
export function ErrorMessage({ error }) {
  return (
    <div className="empty-state" role="alert">
      <p>Chưa tải được dữ liệu. Hãy kiểm tra kết nối rồi thử lại.</p>
      <p className="muted-text">{error?.message}</p>
      <button className="btn btn-outline" onClick={() => window.location.reload()}>
        Thử lại
      </button>
    </div>
  );
}
export function Status({ value }) {
  const [label, color] = statuses[value] || [value || 'Chưa rõ', 'default'];
  return <span className={`status-tag status-${color}`}>{label.toUpperCase()}</span>;
}
export function Field({ label, name, as = 'input', children, error, ...props }) {
  const id = useId();
  const Tag = as;
  return (
    <div className="input-group">
      <label htmlFor={id}>{label}</label>
      <Tag id={id} name={name} aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined} {...props}>
        {children}
      </Tag>
      {error && <p id={`${id}-error`} className="mfc-field-error" role="alert">{error}</p>}
    </div>
  );
}
// A shared overlay gives drawers and dialogs keyboard focus and restores it on close.
export function Overlay({ title, close, drawer = false, className = '', children, footer }) {
  const panel = useRef(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  const titleId = useId();
  useEffect(() => {
    const current = panel.current;
    const previous = document.activeElement;
    const underneath = openOverlays.at(-1);
    openOverlays.push(current);
    document.body.classList.add('drawer-lock');
    current.querySelector('button, a, input, select, textarea, [tabindex="0"]')?.focus();
    if (underneath) underneath.setAttribute('inert', '');
    function keydown(event) {
      if (openOverlays.at(-1) !== current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== 'Tab') return;
      const focusable = [
        ...current.querySelectorAll(
          'button, a[href], input, select, textarea, [tabindex="0"]',
        ),
      ].filter((element) => !element.disabled && element.getClientRects().length);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      const wasTop = openOverlays.at(-1) === current;
      openOverlays.splice(openOverlays.indexOf(current), 1);
      if (!openOverlays.length) document.body.classList.remove('drawer-lock');
      if (wasTop) {
        openOverlays.at(-1)?.removeAttribute('inert');
        if (previous?.isConnected) previous.focus();
      }
    };
  }, []);
  return createPortal(
    <div
      className={drawer ? 'drawer-overlay open' : 'modal-overlay'}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${drawer ? 'drawer-panel' : 'modal'} ${className}`}
      >
        <div className={drawer ? 'drawer-header' : 'modal-header'}>
          <h2 className={drawer ? 'drawer-title' : 'modal-title'} id={titleId}>
            {title}
          </h2>
          <button className="drawer-close" type="button" aria-label="Đóng" onClick={close}>
            <Icon name="xmark" />
          </button>
        </div>
        <div className={drawer ? 'drawer-body' : 'modal-body'}>{children}</div>
        {footer && <div className={drawer ? 'drawer-footer' : 'modal-footer'}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  title,
  question,
  note,
  icon = 'circle-question',
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  pendingLabel = 'Đang xử lý…',
  danger = false,
  action,
  close,
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Overlay
      title={title}
      className="mfc-confirm-dialog"
      close={() => {
        if (!busy) close();
      }}
      footer={
        <>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-gold'}`}
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                if ((await action()) !== false) close();
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name={icon} />
            {busy ? pendingLabel : confirmLabel}
          </button>
        </>
      }
    >
      <div className={`mfc-confirm-symbol${danger ? ' is-danger' : ''}`}>
        <Icon name={icon} />
      </div>
      <h3 className="mfc-confirm-question">{question}</h3>
      {note && <p className="mfc-confirm-note">{note}</p>}
    </Overlay>
  );
}
