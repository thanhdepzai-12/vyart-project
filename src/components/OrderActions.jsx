import { useState } from 'react';
import useApiResource from '../hooks/useApiResource';
import { apiRequest } from '../services/apiClient';
import { useShop } from '../state/ShopContext';
import BankInstructions from './BankInstructions';
import { Loader } from './UI';

export const paymentLabels = {
  unpaid: 'Chưa thanh toán',
  pending_verification: 'Chờ kiểm tra',
  paid: 'Đã thanh toán',
  failed: 'Minh chứng chưa được xác nhận',
  refunded: 'Đã hoàn tiền',
};

export default function OrderActions({ order, reload, openByDefault = false }) {
  const { toast } = useShop();
  const [open, setOpen] = useState(openByDefault);
  const [busy, setBusy] = useState(false);
  const transferable =
    order.payment.method === 'bank_transfer' &&
    order.status !== 'cancelled' &&
    ['unpaid', 'pending_verification', 'failed'].includes(order.payment.status);
  const paymentPath = `/orders/${order.id}/payment`;
  const instructions = useApiResource(open && transferable ? paymentPath : null);

  async function act(path, body) {
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest(path, { method: 'POST', body });
      toast('Đã cập nhật đơn hàng.', 'success');
      reload();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mfc-order-payment" aria-label="Thanh toán đơn hàng">
      <p>{paymentLabels[order.payment.status] || order.payment.status}</p>
      <div className="mfc-commerce-actions">
        {transferable && (
          <button
            type="button"
            className="btn btn-outline"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Ẩn thông tin chuyển khoản' : 'Xem thông tin chuyển khoản'}
          </button>
        )}
        {order.status === 'pending' && (
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Hủy đơn hàng ${order.code}?`))
                void act(`/orders/${order.id}/cancel`);
            }}
          >
            Hủy đơn
          </button>
        )}
      </div>
      {instructions.loading && <Loader />}
      {instructions.error && <p role="alert">{instructions.error.message}</p>}
      <BankInstructions data={instructions.data} path={paymentPath} onPaid={reload} />
    </section>
  );
}
