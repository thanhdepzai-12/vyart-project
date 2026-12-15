import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useShop } from '../../state/ShopContext';
import { currency, itemKey } from '../../utils/shop';
import { productImageSrc, productImageSrcSet } from '../../utils/assets';
import { ErrorMessage, Field, Icon, Loader } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import { placeOrder } from '../../services/commerceService';
import { apiRequest } from '../../services/apiClient';
import '../../styles/checkout.css';

const addressPath = '/profile?tab=addresses&return=checkout';
const pad2 = (number) => String(number).padStart(2, '0');

export default function Checkout() {
  const { cart, total, dispatch, toast } = useShop();
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState('cod');
  const [discountCode, setDiscountCode] = useState('');
  const [discount, setDiscount] = useState(null);
  const [discountError, setDiscountError] = useState('');
  const [checkingDiscount, setCheckingDiscount] = useState(false);
  const applyingDiscount = useRef(false);
  const submitting = useRef(false);
  const checkoutKey = useRef(null);
  const navigate = useNavigate();
  const methods = useApiResource('/payments/options');
  const addresses = useApiResource('/profile/addresses');
  const shippingAddress = addresses.data?.find((address) => address.is_default) ?? addresses.data?.[0];
  const totalQty = cart.reduce((sum, item) => sum + Number(item.qty || 1), 0);
  const code = discountCode.trim().toUpperCase();
  const applied = discount?.code === code && discount.subtotal === total ? discount : null;

  async function applyDiscount(event) {
    event.preventDefault();
    if (!code || applied || applyingDiscount.current || submitting.current) return;
    applyingDiscount.current = true;
    setCheckingDiscount(true);
    setDiscountError('');
    try {
      const { data } = await apiRequest('/checkout/discount', {
        method: 'POST',
        body: { discount_code: code, subtotal: total },
      });
      setDiscount({ ...data, subtotal: total });
    } catch (failure) {
      setDiscount(null);
      setDiscountError(failure.errors?.discount_code?.[0] || failure.message);
    } finally {
      applyingDiscount.current = false;
      setCheckingDiscount(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || applyingDiscount.current || !cart.length || !shippingAddress) return;
    submitting.current = true;
    setBusy(true);
    setDiscountError('');
    const note = String(new FormData(event.currentTarget).get('note') || '').trim();
    try {
      const attempt = JSON.stringify([cart, shippingAddress.id, note, code, method]);
      if (checkoutKey.current?.attempt !== attempt) {
        checkoutKey.current = { attempt, key: crypto.randomUUID() };
      }
      const { data: order } = await placeOrder(cart, {
        addressId: shippingAddress.id,
        note,
        discountCode: code,
        method,
        key: checkoutKey.current.key,
      });
      dispatch({ type: 'clear' });
      if (method === 'bank_transfer') {
        navigate(`/checkout/payment?type=order&id=${order.id}`, { replace: true });
      } else {
        toast('Đặt hàng thành công.', 'success');
        navigate('/success', { replace: true });
      }
    } catch (error) {
      if (error.errors?.discount_code?.[0]) setDiscountError(error.errors.discount_code[0]);
      else toast(error.message || 'Chưa đặt được đơn. Hãy thử lại.', 'error');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!cart.length) {
    return (
      <div className="mfc-co-page">
        <div className="container empty-state mfc-co-empty">
          <Icon name="cart-shopping" />
          <h3>Giỏ hàng đang trống</h3>
          <p className="muted-text">Chọn máy ảnh hoặc phụ kiện để tiếp tục đặt hàng.</p>
          <Link to="/products" className="btn btn-gold">Xem sản phẩm</Link>
        </div>
      </div>
    );
  }

  if (addresses.loading && !addresses.data) return <Loader />;
  if (addresses.error) return <ErrorMessage error={addresses.error} />;
  if (!shippingAddress) return <Navigate to={addressPath} replace />;

  return (
    <div className="mfc-co-page">
      <div className="container mfc-co-container">
        <header className="mfc-co-desktop-header">
          <h1 className="mfc-co-hero-title">Thanh toán</h1>
          <Link to="/products" className="mfc-co-back-link"><Icon name="arrow-left" /> Xem sản phẩm</Link>
        </header>

        <div className="mfc-co-shell">
          <div className="mfc-co-mobile-head">
            <h2 className="mfc-co-mobile-title">Thanh toán đơn hàng</h2>
            <Link to="/products" className="mfc-co-close-circle" aria-label="Quay lại cửa hàng"><Icon name="xmark" /></Link>
          </div>

          <form id="checkout-order" onSubmit={submit} className="mfc-co-form-col">
            <section className="mfc-co-bag-col" aria-label="Tóm tắt giỏ hàng">
              <div className="mfc-co-bag-head"><h2>Giỏ hàng ({totalQty})</h2></div>
              <div className="mfc-co-items">
                {cart.map((item) => {
                  const key = itemKey(item);
                  return (
                    <div className="mfc-co-item-row" key={key}>
                      <div className="mfc-co-thumb">
                        <img src={productImageSrc(item.img)} srcSet={productImageSrcSet(item.img)}
                          alt={item.title} loading="lazy" decoding="async" />
                      </div>
                      <div className="mfc-co-item-info">
                        <strong className="mfc-co-item-title">{item.title}</strong>
                        <span className="mfc-co-item-meta">Đơn giá {currency(item.currentPrice)}</span>
                      </div>
                      <div className="mfc-co-stepper" aria-label={`Số lượng ${item.title}`}>
                        <button type="button" className="mfc-co-step-btn" aria-label={`Giảm số lượng ${item.title}`}
                          disabled={busy || checkingDiscount}
                          onClick={() => dispatch(item.qty > 1 ? { type: 'quantity', key, delta: -1 } : { type: 'remove', key })}>−</button>
                        <span className="mfc-co-step-val">{pad2(item.qty)}</span>
                        <button type="button" className="mfc-co-step-btn" aria-label={`Tăng số lượng ${item.title}`}
                          disabled={busy || checkingDiscount}
                          onClick={() => dispatch({ type: 'quantity', key, delta: 1 })}>+</button>
                      </div>
                      <div className="mfc-co-item-price">{currency(item.currentPrice * item.qty)}</div>
                    </div>
                  );
                })}
              </div>
              <div className="mfc-co-totals">
                <div className="mfc-co-total-line"><span>Số lượng</span><span className="mfc-co-tabular">{pad2(totalQty)}</span></div>
                <div className="mfc-co-total-line"><span>Tạm tính</span><span className="mfc-co-tabular">{currency(total)}</span></div>
                <div className="mfc-co-total-line"><span>Phí vận chuyển</span><span className="mfc-co-free-tag">Miễn phí</span></div>
                {applied && <div className="mfc-co-total-line"><span>Giảm giá</span><span className="mfc-co-tabular">−{currency(applied.amount)}</span></div>}
                <div className="mfc-co-grand-total">
                  <div>
                    <span className="mfc-co-grand-label">Tổng cộng</span>
                    <span className="mfc-co-return-note"><Icon name="shield-halved" /> Đổi trả miễn phí trong 30 ngày</span>
                  </div>
                  <strong className="mfc-co-grand-price">{currency(applied?.total ?? total)}</strong>
                </div>
              </div>
            </section>

            <section className="mfc-co-section mfc-co-info-section">
              <div className="mfc-co-section-head">
                <h2 className="mfc-co-section-title">Địa chỉ giao hàng</h2>
                <span className="mfc-co-section-meta">Mặc định</span>
              </div>
              <div className="mfc-co-delivery-card mfc-co-saved-address">
                <div>
                  <strong>{shippingAddress.full_name} · {shippingAddress.phone}</strong>
                  <p>{shippingAddress.address}</p>
                </div>
                <Link to={addressPath} className="btn btn-outline">Đổi địa chỉ</Link>
              </div>
              <Field label="Ghi chú đơn hàng (tùy chọn)" name="note" as="textarea" rows={3} maxLength={1000}
                placeholder="Ví dụ: Thời gian bạn có thể nhận hàng" />
            </section>

            <section className="mfc-co-section mfc-co-delivery-section">
              <div className="mfc-co-section-head">
                <h2 className="mfc-co-section-title">Vận chuyển</h2>
                <span className="mfc-co-section-meta">Toàn quốc</span>
              </div>
              <div className="mfc-co-delivery-card">
                <span className="mfc-co-delivery-icon" aria-hidden="true"><Icon name="truck-fast" /></span>
                <div className="mfc-co-delivery-copy"><strong>2–4 ngày làm việc</strong><span>Giao hàng tiêu chuẩn VYART. Đóng gói chống sốc.</span></div>
                <span className="mfc-co-delivery-price">Miễn phí</span>
              </div>
            </section>

            <section className="mfc-co-section mfc-co-payment-section">
              <h2 className="mfc-co-section-title">Phương thức thanh toán</h2>
              <div className="mfc-co-payment-list" role="radiogroup" aria-label="Phương thức thanh toán">
                <label className={`mfc-co-radio-row${method === 'cod' ? ' is-selected' : ''}`}>
                  <input type="radio" name="method" value="cod" checked={method === 'cod'} onChange={() => setMethod('cod')} />
                  <span className="mfc-co-radio-dot" aria-hidden="true" />
                  <span className="mfc-co-radio-copy"><strong>Thanh toán khi nhận hàng (COD)</strong><span>Kiểm tra tình trạng thiết bị trước khi thanh toán.</span></span>
                  <span className="mfc-co-pay-badge">COD</span>
                </label>
                {methods.data?.bank_transfer && (
                  <label className={`mfc-co-radio-row${method === 'bank_transfer' ? ' is-selected' : ''}`}>
                    <input type="radio" name="method" value="bank_transfer" checked={method === 'bank_transfer'} onChange={() => setMethod('bank_transfer')} />
                    <span className="mfc-co-radio-dot" aria-hidden="true" />
                    <span className="mfc-co-radio-copy"><strong>Chuyển khoản ngân hàng qua SePay</strong><span>Quét mã QR của đơn. Hệ thống tự xác nhận giao dịch.</span></span>
                    <span className="mfc-co-pay-badge">SePay</span>
                  </label>
                )}
              </div>
              {methods.loading && <p className="muted-text" role="status">Đang kiểm tra lựa chọn chuyển khoản…</p>}
              {methods.error && (
                <div>
                  <p className="muted-text" role="alert">Chưa tải được lựa chọn chuyển khoản.</p>
                  <button type="button" className="btn btn-outline" disabled={busy}
                    onClick={methods.reload}>Thử tải lại phương thức</button>
                </div>
              )}
              {methods.data?.bank_transfer === false && <p className="muted-text">Chuyển khoản qua SePay hiện chưa khả dụng.</p>}
            </section>

            <div className="mfc-co-desktop-submit">
              <button type="submit" disabled={busy || checkingDiscount} className="mfc-co-submit-btn mfc-co-submit-desktop">
                {busy ? 'ĐANG XỬ LÝ…' : method === 'bank_transfer' ? 'THANH TOÁN' : 'XÁC NHẬN ĐẶT HÀNG'}
              </button>
            </div>
          </form>

          <form className="mfc-co-discount-col" aria-label="Mã giảm giá" onSubmit={applyDiscount}>
            <Field label="Mã giảm giá (nếu có)" name="discountCode" value={discountCode} maxLength={40}
              error={discountError}
              disabled={checkingDiscount || busy} onChange={(event) => {
                setDiscountCode(event.target.value);
                setDiscountError('');
              }} placeholder="Nhập mã giảm giá" />
            <button className="btn btn-outline" type="submit" disabled={!code || checkingDiscount || busy || Boolean(applied)}>
              {checkingDiscount ? 'Đang kiểm tra…' : applied ? 'Đã áp dụng' : 'Áp dụng'}
            </button>
          </form>

          <div className="mfc-co-mobile-actions">
            <Link to="/products" className="mfc-co-continue-pill">Xem sản phẩm</Link>
            <button type="submit" form="checkout-order" disabled={busy || checkingDiscount} className="mfc-co-submit-btn mfc-co-submit-mobile">
              <span>{busy ? 'Đang xử lý…' : method === 'bank_transfer' ? 'Thanh toán' : 'Đặt hàng ngay'}</span>
              <Icon name="chevron-right" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
