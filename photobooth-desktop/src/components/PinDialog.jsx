import { useEffect, useRef, useState } from 'react';
import SvgIcon from './SvgIcon';
import PinCodeInput from './PinCodeInput';

export default function PinDialog({ open, managed = false, onClose, onSuccess }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setPin('');
      setError('');
      const initialFocus = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(initialFocus);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!pin.trim()) {
      setError('Vui lòng nhập mã PIN Quản trị.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await window.boothApi.verifyAdminPin(pin.trim());
      if (res?.ok) {
        onSuccess();
      } else {
        setError('Mã PIN không chính xác.');
        setPin('');
        inputRef.current?.focus();
      }
    } catch {
      setError('Không thể xác thực mã PIN.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pb-pin-heading"
      onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <div className="pb-pin-card">
        <button type="button" className="pb-pin-close" onClick={onClose} aria-label="Đóng">
          <SvgIcon name="x" size={18} />
        </button>
        <h3 id="pb-pin-heading">Mở khóa quản trị</h3>
        <p>{managed ? 'Dùng PIN đã đặt trong tài khoản MYFCam.' : 'Nhập PIN của buồng Photo Booth này.'}</p>

        <form onSubmit={handleSubmit} className="pb-pin-form">
          <PinCodeInput ref={inputRef} label={managed ? 'PIN 4 số' : 'PIN 4–6 số'}
            length={managed ? 4 : 6} minLength={4} value={pin} onChange={setPin}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'pb-pin-error' : undefined} />
          {error && <div id="pb-pin-error" className="pb-inline-error" role="alert">{error}</div>}
          <div className="pb-pin-actions">
            <button type="submit" className="pb-btn pb-btn-primary" disabled={busy}>
              {busy ? 'Đang kiểm tra...' : 'Mở Quản trị'}
            </button>
            <button type="button" className="pb-btn pb-btn-ghost" onClick={onClose}>
              Hủy
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
