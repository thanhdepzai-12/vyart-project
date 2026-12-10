import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import BankInstructions from '../components/BankInstructions';
import { Empty, ErrorMessage, Icon, Loader } from '../components/UI';
import useApiResource from '../hooks/useApiResource';
import { apiRequest } from '../services/apiClient';
import { useShop } from '../state/ShopContext';
import { currency } from '../utils/shop';
import '../styles/checkout.css';

export default function CheckoutPayment() {
  const [params] = useSearchParams();
  const type = params.get('type');
  const id = params.get('id');
  if (!['order', 'software'].includes(type) || !/^[1-9]\d*$/.test(id ?? '')) {
    return <div className="container"><Empty>Không tìm thấy đơn thanh toán.</Empty></div>;
  }

  return <PaymentSession key={`${type}:${id}`} software={type === 'software'} id={id} />;
}

function PaymentSession({ software, id }) {
  const { toast } = useShop();
  const path = software ? `/software/purchases/${id}/payment` : `/orders/${id}/payment`;
  const payment = useApiResource(path);
  const [confirmed, setConfirmed] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const onPaid = useCallback(() => setConfirmed(true), []);
  const successHeading = useRef(null);
  const details = payment.data;
  const paid = confirmed || details?.state === 'paid';
  const history = software ? '/profile?tab=history&type=software' : `/profile?tab=history&type=products&order=${id}`;

  useEffect(() => {
    if (confirmed) successHeading.current?.focus();
  }, [confirmed]);

  useEffect(() => {
    if (!software || !paid) return;
    const controller = new AbortController();
    apiRequest(`/software/purchases/${id}/desktop-credentials`, {
      method: 'POST',
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted && response?.data?.key) {
          setCredentials(response.data);
        }
      })
      .catch(() => {
        // Non-desktop software plans or transient fetch errors still allow viewing in Profile.
      });
    return () => controller.abort();
  }, [id, paid, software]);

  async function copyAccessToken() {
    if (!credentials?.key) return;
    try {
      await navigator.clipboard.writeText(credentials.key);
      toast('Đã sao chép mã Access Token.', 'success');
    } catch {
      toast('Hãy bôi đen và sao chép mã Access Token.', 'warning');
    }
  }

  return (
    <div className="mfc-co-page">
      <section className="container mfc-co-payment-page" aria-labelledby="checkout-payment-heading">
        {paid ? (
          <div className="mfc-co-transfer-success">
            <Icon name="circle-check" />
            <h1 id="checkout-payment-heading" ref={successHeading} tabIndex={-1}>Thanh toán thành công</h1>
            {details && <p className="mfc-co-transfer-amount">{currency(details.amount)}</p>}
            <p>{software
              ? 'Cảm ơn bạn đã mua phần mềm VYART. Giao dịch đã được lưu vào lịch sử và mã access đã sẵn sàng trong Hồ sơ (đồng thời sẽ được gửi tới email tài khoản của bạn).'
              : 'Cảm ơn bạn đã mua hàng tại VYART. Biên nhận sẽ được gửi tới email tài khoản của bạn.'}</p>
            {software && credentials?.key && (
              <div className="mfc-co-access-token" role="status">
                <span className="mfc-co-access-token-label">Mã Access Token của bạn</span>
                <code className="mfc-license-key">{credentials.key}</code>
                <button type="button" className="btn btn-outline" onClick={() => void copyAccessToken()}>
                  <Icon name="copy" /> Sao chép mã Access Token
                </button>
              </div>
            )}
            <div className="mfc-co-success-actions">
              <Link className="btn btn-gold" to={software ? '/profile?tab=software' : history}>
                {software ? 'Mở Phần mềm của tôi' : 'Xem đơn hàng'}
              </Link>
              {software && (
                <Link className="btn btn-outline" to={history}>
                  Xem lịch sử giao dịch
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            <header className="mfc-co-transfer-header">
              <h1 id="checkout-payment-heading">{software ? 'Thanh toán phần mềm' : 'Thanh toán đơn hàng'}</h1>
              <Link className="mfc-co-back-link" to={history}><Icon name="clock-rotate-left" /> Lịch sử giao dịch</Link>
            </header>
            {payment.loading && <Loader text="Đang tải thông tin chuyển khoản…" />}
            {payment.error && <ErrorMessage error={payment.error} />}
            <BankInstructions data={details} path={path} onPaid={onPaid} checkout />
          </>
        )}
      </section>
    </div>
  );
}
