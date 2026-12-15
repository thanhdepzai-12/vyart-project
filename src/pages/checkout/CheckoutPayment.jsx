import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import BankInstructions from '../../components/checkout/BankInstructions';
import { Empty, ErrorMessage, Icon, Loader } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import { apiRequest } from '../../services/apiClient';
import { useShop } from '../../state/ShopContext';
import { currency } from '../../utils/shop';
import '../../styles/checkout.css';

export default function CheckoutPayment() {
  const [params] = useSearchParams();
  const type = params.get('type');
  const id = params.get('id');
  if (!['order', 'software'].includes(type) || !/^[1-9]\d*$/.test(id ?? '')) {
    return <div className="container"><Empty>Không tìm thấy giao dịch cần thanh toán.</Empty></div>;
  }

  return <PaymentSession key={`${type}:${id}`} software={type === 'software'} id={id} />;
}

function PaymentSession({ software, id }) {
  const { toast } = useShop();
  const path = software ? `/software/purchases/${id}/payment` : `/orders/${id}/payment`;
  const payment = useApiResource(path);
  const [confirmed, setConfirmed] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const [credentialLoad, setCredentialLoad] = useState('idle');
  const [credentialAttempt, setCredentialAttempt] = useState(0);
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
    setCredentialLoad('loading');
    apiRequest(`/software/purchases/${id}/desktop-credentials`, {
      method: 'POST',
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response?.data?.key) setCredentials(response.data);
        setCredentialLoad('finished');
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        const retryable = !error.status || error.status === 429 || error.status >= 500;
        setCredentialLoad(retryable ? 'retry' : 'finished');
      });
    return () => controller.abort();
  }, [credentialAttempt, id, paid, software]);

  async function copyAccessToken() {
    if (!credentials?.key) return;
    try {
      await navigator.clipboard.writeText(credentials.key);
      toast('Đã sao chép mã kích hoạt.', 'success');
    } catch {
      toast('Hãy chọn mã kích hoạt rồi sao chép.', 'warning');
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
              ? 'Cảm ơn bạn đã mua gói kích hoạt VYART. Xem mã kích hoạt trong mục Phần mềm của tôi hoặc trong email.'
              : 'Cảm ơn bạn đã mua hàng tại VYART. Biên nhận sẽ được gửi đến email bạn dùng cho tài khoản.'}</p>
            {credentialLoad === 'loading' && <p role="status">Đang lấy mã kích hoạt…</p>}
            {credentialLoad === 'retry' && (
              <div>
                <p role="alert">Chưa lấy được mã kích hoạt.</p>
                <button type="button" className="btn btn-outline"
                  onClick={() => {
                    setCredentialLoad('loading');
                    setCredentialAttempt((attempt) => attempt + 1);
                  }}>Thử tải lại mã</button>
              </div>
            )}
            {software && credentials?.key && (
              <div className="mfc-co-access-token" role="status">
                <span className="mfc-co-access-token-label">Mã kích hoạt của bạn</span>
                <code className="mfc-license-key">{credentials.key}</code>
                <button type="button" className="btn btn-outline" onClick={() => void copyAccessToken()}>
                  <Icon name="copy" /> Sao chép mã kích hoạt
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
              <h1 id="checkout-payment-heading">{software ? 'Thanh toán gói kích hoạt' : 'Thanh toán đơn hàng'}</h1>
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
