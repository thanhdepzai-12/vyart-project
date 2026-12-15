import { useId, useState } from 'react';
import { Icon, Overlay } from '../../components/common/UI';
import { useShop } from '../../state/ShopContext';

export function PanelHeading({ title, subtitle, children }) {
  return (
    <div className="dash-panel-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="dash-actions">{children}</div>
    </div>
  );
}
export function SearchField({ label, name, value, onChange, placeholder, maxLength }) {
  const id = useId();
  return (
    <div className={label ? 'dash-search input-group' : 'dash-search'}>
      {label && <label htmlFor={id}>{label}</label>}
      <div className="dash-search-control">
        <input
          id={id}
          type="search"
          name={name}
          aria-label={label ? undefined : placeholder || 'Tìm kiếm'}
          placeholder={placeholder}
          maxLength={maxLength}
          value={value}
          onChange={onChange && ((event) => onChange(event.target.value))}
        />
        <Icon name="magnifying-glass" />
      </div>
    </div>
  );
}
export function RecordCount({ count, total }) {
  return (
    <span className="dash-record-count">
      {count} / {total} bản ghi
    </span>
  );
}
export function ConfirmAction({
  title,
  question,
  note,
  icon,
  confirmLabel,
  pendingLabel,
  danger = false,
  action,
  close,
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Overlay
      title={title}
      className="dash-dialog dash-confirm-dialog"
      close={() => {
        if (!busy) close();
      }}
    >
      <div className={`dash-confirm-symbol${danger ? ' danger' : ''}`}>
        <Icon name={icon} />
      </div>
      <h3>{question}</h3>
      {note && <p>{note}</p>}
      <div className="dash-form-footer">
        <button type="button" className="dash-button secondary" disabled={busy} onClick={close}>
          Hủy
        </button>
        <button
          type="button"
          className={`dash-button ${danger ? 'danger' : 'primary'}`}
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
      </div>
    </Overlay>
  );
}
export function ConfirmDelete({ title, name, note, remove, close }) {
  const { toast } = useShop();
  return (
    <ConfirmAction
      title={title}
      question={`Xóa ${name}?`}
      note={note || 'Thao tác này sẽ xóa bản ghi khỏi hệ thống và không thể hoàn tác.'}
      icon="trash-can"
      confirmLabel="Xác nhận xóa"
      pendingLabel="Đang xóa..."
      danger
      action={async () => {
        try {
          await remove();
          toast('Đã xóa dữ liệu thành công.', 'success');
        } catch (error) {
          toast(`Không thể xóa: ${error.message}`, 'error');
          return false;
        }
      }}
      close={close}
    />
  );
}
export function ImagePreview({ src, title, close }) {
  return (
    <Overlay title="Xem trước hình ảnh" className="dash-dialog dash-image-dialog" close={close}>
      <div className="dash-full-image">
        <img src={src} alt={title} />
      </div>
      <p className="dash-image-caption">{title}</p>
    </Overlay>
  );
}
export function TableExport({ exportRows, count, disabled }) {
  return (
    <button
      className="dash-button secondary"
      disabled={disabled}
      title={`Xuất ${count} bản ghi đã lọc`}
      onClick={exportRows}
    >
      <Icon name="file-excel" />
      Xuất Excel
    </button>
  );
}
