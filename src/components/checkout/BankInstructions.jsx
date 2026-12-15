import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { currency } from '../../utils/shop';
import { Icon } from '../common/UI';
import '../../styles/sepay.css';

export default function BankInstructions({ data, path, onPaid, checkout = false }) {
  if (!data) return null;
  return <SepayInstructions key={data.reference} initial={data} path={path} onPaid={onPaid} checkout={checkout} />;
}

function BankDetails({ data }) {
  return (
    <dl className="mfc-bank-details">
      <dt>Ngân hàng</dt>
      <dd>{data.name}</dd>
      <dt>Số tài khoản</dt>
      <dd>{data.account}</dd>
      <dt>Chủ tài khoản</dt>
      <dd>{data.holder}</dd>
      <dt>Số tiền</dt>
      <dd>{currency(data.amount)}</dd>
      <dt>Nội dung chuyển khoản</dt>
      <dd>{data.description || data.reference}</dd>
    </dl>
  );
}

const statusLabels = {
  waiting: 'Đang chờ chuyển khoản', expired: 'Mã thanh toán đã hết hạn', paid: 'Thanh toán thành công',
  received: 'Đã nhận thanh toán, đang xử lý', review: 'Giao dịch cần đối soát', canceled: 'Đơn đã hủy', refunded: 'Đã hoàn tiền',
  legacy: 'Đơn cũ chưa có mã SePay',
};
const legacyHelp = 'Nếu đã chuyển khoản cho đơn này, vui lòng liên hệ VYART để đối soát.';

function SepayInstructions({ initial, path, onPaid, checkout }) {
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState('');
  const current = useRef(initial);
  const state = data.state;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const started = Date.now();
    let timer;
    let inFlight = false;
    const shouldPoll = () => {
      const nextState = current.current.state;
      const expiresAt = Date.parse(current.current.expires_at);
      const awaitingDelayedConfirmation = checkout && Date.now() < expiresAt + 120_000;
      return nextState === 'waiting' || nextState === 'received'
        || (nextState === 'expired' && awaitingDelayedConfirmation);
    };
    const poll = async () => {
      clearTimeout(timer);
      if (document.hidden || inFlight || !shouldPoll()) return;
      inFlight = true;
      try {
        const response = await apiRequest(path, { signal: controller.signal, cache: 'no-store' });
        if (controller.signal.aborted) return;
        const previous = current.current.state;
        current.current = response.data;
        setData(response.data);
        if (previous !== 'paid' && response.data.state === 'paid') onPaid?.();
      } catch {
        // A temporary connection error is retried on the next poll.
      } finally {
        inFlight = false;
        if (!controller.signal.aborted && shouldPoll()) {
          timer = setTimeout(poll, checkout || Date.now() - started < 60000 ? 4000 : 12000);
        }
      }
    };
    timer = setTimeout(poll, 4000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [checkout, path, onPaid]);

  async function copy(value) {
    try { await navigator.clipboard.writeText(value); setStatus('Đã sao chép.'); }
    catch { setStatus('Hãy bôi đen và sao chép thông tin.'); }
  }

  if (checkout) return <CheckoutInstructions data={data} status={status} copy={copy} />;

  return <div className="mfc-sepay-payment">
    <p aria-live="polite"><strong>{statusLabels[state]}</strong></p>
    {state === 'legacy' && <p>{legacyHelp}</p>}
    {data.label && <p>{data.label}</p>}
    {data.qr_url && state === 'waiting' && <PaymentQr url={data.qr_url} />}
    {state === 'waiting' && data.account && <BankDetails data={data} />}
    {data.expires_at && <p>Hạn thanh toán {new Date(data.expires_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
    <div className="mfc-sepay-actions">
      {state === 'waiting' && data.account && <>
        <button className="btn btn-outline" type="button" onClick={() => void copy(data.account)}>Sao chép số tài khoản</button>
        <button className="btn btn-outline" type="button" onClick={() => void copy(data.description || data.reference)}>Sao chép nội dung</button>
      </>}
    </div>
    {status && <small role="status">{status}</small>}
  </div>;
}

function PaymentQr({ url }) {
  return <img className="mfc-sepay-qr" src={url} width="240" height="240" referrerPolicy="no-referrer" alt="QR chuyển khoản cho đơn này" />;
}

function useRemainingSeconds(expiresAt) {
  const deadline = Date.parse(expiresAt);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    let timeout;
    function tick() {
      const current = Date.now();
      const remaining = deadline - current;
      setNow(current);
      if (remaining > 0) timeout = setTimeout(tick, (remaining % 1000) || 1000);
    }
    tick();
    return () => clearTimeout(timeout);
  }, [deadline]);

  return Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

function CheckoutInstructions({ data, status, copy }) {
  const state = data.state;
  const remaining = useRemainingSeconds(state === 'waiting' ? data.expires_at : null);
  const displayState = state === 'waiting' && remaining === 0 ? 'expired' : state;
  const waiting = displayState === 'waiting';
  const received = displayState === 'received';
  const time = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;

  return (
    <div className="mfc-co-transfer">
      {waiting && (
        <div className={`mfc-co-transfer-body${data.qr_url ? ' has-qr' : ''}`}>
          {data.qr_url && (
            <div className="mfc-co-transfer-scan">
              <div className="mfc-co-transfer-qr"><PaymentQr url={data.qr_url} /></div>
              <p>Mở ứng dụng ngân hàng và quét mã QR</p>
              {remaining !== null && <p className="mfc-co-transfer-time" role="timer" aria-label="Thời gian mã QR còn hiệu lực"><Icon name="clock" /> {time}</p>}
            </div>
          )}
          <div className="mfc-co-transfer-details">
            <p className="mfc-co-transfer-label">Số tiền chuyển khoản</p>
            <p className="mfc-co-transfer-amount">{currency(data.amount)}</p>
            {data.account && <CheckoutBankDetails data={data} copy={copy} />}
            {!data.qr_url && remaining !== null && <p className="mfc-co-transfer-time"><Icon name="clock" /> Còn {time}</p>}
            {status && <small role="status">{status}</small>}
          </div>
        </div>
      )}
      <div className={`mfc-co-transfer-status is-${displayState}`} role="status">
        <Icon name={waiting || received ? 'rotate' : displayState === 'expired' ? 'clock' : 'circle-info'} className={received ? 'fa-spin' : ''} />
        <div>
          <strong>{statusLabels[displayState] ?? 'Đang kiểm tra giao dịch'}</strong>
          {waiting && <p>Khi SePay xác nhận khoản chuyển, trạng thái sẽ tự cập nhật.</p>}
          {received && <p>Trang sẽ hiện xác nhận khi giao dịch xử lý xong.</p>}
          {displayState === 'expired' && <p>Nếu đã chuyển khoản, bạn có thể xem cập nhật trong lịch sử giao dịch.</p>}
          {displayState === 'review' && <p>Vui lòng xem lịch sử giao dịch hoặc liên hệ VYART để được hỗ trợ.</p>}
          {displayState === 'legacy' && <p>{legacyHelp}</p>}
        </div>
      </div>
    </div>
  );
}

function CheckoutBankDetails({ data, copy }) {
  const description = data.description || data.reference;
  return (
    <dl className="mfc-co-transfer-bank">
      <div><dt>Ngân hàng</dt><dd>{data.name}</dd></div>
      <div><dt>Chủ tài khoản</dt><dd>{data.holder}</dd></div>
      <div><dt>Số tài khoản</dt><dd><span>{data.account}</span><button className="btn btn-outline" type="button" aria-label="Sao chép số tài khoản" onClick={() => void copy(data.account)}><Icon name="copy" /></button></dd></div>
      <div><dt>Nội dung chuyển khoản</dt><dd><span>{description}</span><button className="btn btn-outline" type="button" aria-label="Sao chép nội dung chuyển khoản" onClick={() => void copy(description)}><Icon name="copy" /></button></dd></div>
    </dl>
  );
}
