import { useEffect, useRef, useState } from 'react';
import SvgIcon from '../components/SvgIcon';

export default function PrintDialog({ previewUrl, copies, onClose, onFinish }) {
  const dialogRef = useRef(null);
  const [printing, setPrinting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!printing) return undefined;
    const timer = setTimeout(async () => {
      if (!window.kioskApi) { window.print(); return; }
      const result = await window.kioskApi.print();
      if (!result.ok) {
        setPrinting(false);
        setError(result.message);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [printing]);

  async function finish() {
    setFinishing(true);
    setError('');
    try {
      await onFinish();
    } catch (err) {
      setError(err.message);
      setFinishing(false);
    }
  }

  return (
    <dialog className="pb-print-dialog pb-kiosk-glass" ref={dialogRef} aria-labelledby="pb-print-heading"
      onCancel={(event) => { event.preventDefault(); if (!finishing) onClose(); }}>
      <div className="booth-print-heading">
        <span><SvgIcon name={printing ? 'check' : 'qr'} size={24} /></span>
        <h2 id="pb-print-heading">{printing ? 'Xác nhận bản in' : 'Lưu ảnh trước khi in'}</h2>
      </div>
      <p>{printing
        ? 'Xác nhận khi bạn đã nhận đủ ảnh. Bạn có thể quay lại để thử in lần nữa.'
        : 'Quét mã QR nếu bạn muốn lưu ảnh về điện thoại. Mã hết hiệu lực khi bạn kết thúc phiên.'}</p>
      <p className="booth-print-copies">{copies} bản in · 10 × 15 cm</p>
      {error && <p role="alert">{error}</p>}
      <div className="pb-result-actions">
        <button type="button" className="btn btn-outline" disabled={finishing} onClick={onClose}>
          {printing ? 'Quay lại hoặc thử in lại' : 'Quay lại để lưu ảnh'}
        </button>
        <button type="button" className="btn btn-gold" disabled={finishing} onClick={printing ? finish : () => setPrinting(true)}>
          {printing ? 'Đã in đủ, kết thúc phiên' : 'Chắc chắn in và kết thúc phiên'}
        </button>
      </div>
      {printing && (
        <div className="pb-print-pages" aria-hidden="true">
          {Array.from({ length: copies }, (_, index) => <img key={index} src={previewUrl} alt="" />)}
        </div>
      )}
    </dialog>
  );
}
