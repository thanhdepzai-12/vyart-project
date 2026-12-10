import { useState } from 'react';
import { buildQuery } from '../../services/apiClient';
import { productsPath } from '../../services/commerceService';
import useApiResource from '../../hooks/useApiResource';
import Pagination from '../../components/Pagination';
import { Field, Overlay, Status } from '../../components/UI';
import { paymentLabels } from '../../components/OrderActions';
import { rentalDate, rentalLabels } from '../../utils/rentals';
import { currency } from '../../utils/shop';
import { SearchField } from '../Shared';
import { dashButton, dashPrimary, formValues, Records, useAccess, useAdminAction } from './shared';

const saleTransitions = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipping', 'cancelled'],
  shipping: ['completed'],
};
const saleLabels = {
  confirmed: 'Xác nhận',
  processing: 'Chuẩn bị hàng',
  shipping: 'Bàn giao vận chuyển',
  completed: 'Hoàn tất',
  cancelled: 'Hủy đơn',
};
const rentalTransitions = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['renting', 'cancelled'],
  renting: ['returned'],
  returned: ['completed'],
  expired: ['cancelled'],
};

export default function LaravelOperationsPanel({ rentals = false }) {
  const can = useAccess();
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(null);
  const [filters, setFilters] = useState({});
  const [creating, setCreating] = useState(false);
  const base = rentals ? '/admin/rentals' : '/admin/orders';
  const resource = useApiResource(base + buildQuery({ page, ...filters }), {
    keepPreviousData: true,
  });
  const { busy, run } = useAdminAction(resource.reload);

  return (
    <section className="dash-panel mfc-admin-section" aria-busy={resource.refreshing || undefined}>
      {!rentals && (
        <form
          className="dash-form dash-toolbar"
          onSubmit={(event) => {
            const fields = formValues(event);
            setPage(1);
            setFilters(fields);
          }}
        >
          <SearchField label="Mã đơn, tên hoặc số điện thoại" name="q" />
          <Field label="Trạng thái" name="status" as="select">
            <option value="">Tất cả</option>
            {['pending', ...Object.keys(saleLabels)].map((status) => (
              <option value={status} key={status}>
                {saleLabels[status] || 'Chờ xác nhận'}
              </option>
            ))}
          </Field>
          <Field label="Từ ngày" name="from" type="date" />
          <Field label="Đến ngày" name="to" type="date" />
          <button className={dashButton}>Lọc đơn</button>
          {can('sales.manage') && can('customers.view') && (
            <button type="button" className={dashPrimary} onClick={() => setCreating(true)}>
              Tạo đơn thủ công
            </button>
          )}
        </form>
      )}
      <Records resource={resource} empty="Chưa có giao dịch.">
        {(order) => (
          <article className="mfc-admin-record" key={order.id}>
            <div>
              <strong>
                {order.code}
                {rentals ? ' · ' + order.product : ''}
              </strong>
              {rentals ? (
                <p>
                  {rentalDate(order.starts_at)} – {rentalDate(order.ends_at)} ·{' '}
                  {rentalLabels[order.status]}
                </p>
              ) : (
                <p>
                  {order.customerInfo?.fullName} · {currency(order.totalAmount)}{' '}
                  <Status value={order.status} />
                </p>
              )}
            </div>
            <button
              type="button"
              className={dashButton}
              aria-expanded={expanded === order.id}
              onClick={() => setExpanded(expanded === order.id ? null : order.id)}
            >
              {expanded === order.id ? 'Ẩn chi tiết' : 'Xem giao dịch'}
            </button>
            {expanded === order.id &&
              (rentals ? (
                <RentalEditor key={order.status} order={order} busy={busy} can={can} run={run} />
              ) : (
                <SaleEditor order={order} busy={busy} can={can} run={run} />
              ))}
          </article>
        )}
      </Records>
      <Pagination admin meta={resource.meta} onChange={setPage} />
      {creating && (
        <Overlay title="Tạo đơn thủ công" className="dash-dialog" close={() => setCreating(false)}>
          <ManualOrderForm busy={busy} run={run} close={() => setCreating(false)} />
        </Overlay>
      )}
    </section>
  );
}

function ManualOrderForm({ busy, run, close }) {
  const customers = useApiResource('/admin/users');
  const products = useApiResource(productsPath({ mode: 'sale', per_page: 100 }));
  const [lines, setLines] = useState([1]);
  const [attempt, setAttempt] = useState(() => ({ fingerprint: '', key: crypto.randomUUID() }));
  const error = customers.error || products.error;
  if (error)
    return (
      <p className="dash-error-note" role="alert">
        {error.message}
      </p>
    );
  if (customers.loading || products.loading) return <p role="status">Đang tải…</p>;
  return (
    <form
      className="dash-form"
      onSubmit={async (event) => {
        const fields = formValues(event);
        const items = lines.map((line) => {
          const product = products.data.find((item) => item.id === fields['product_' + line]);
          return {
            product_id: Number(product.id),
            quantity: Number(fields['qty_' + line]),
            expected_price: product.currentPrice,
          };
        });
        const body = {
          user_id: Number(fields.user_id),
          method: 'cod',
          items,
          customer_info: {
            fullName: fields.fullName,
            phone: fields.phone,
            address: fields.address,
            note: fields.note,
          },
        };
        const fingerprint = JSON.stringify(body);
        const current =
          attempt.fingerprint && attempt.fingerprint !== fingerprint
            ? crypto.randomUUID()
            : attempt.key;
        setAttempt({ fingerprint, key: current });
        if (await run('/admin/orders', 'POST', body, { 'Idempotency-Key': current })) close();
      }}
    >
      <Field label="Khách hàng" name="user_id" as="select" required>
        <option value="">Chọn tài khoản</option>
        {customers.data
          ?.filter((user) => user.role === 'customer')
          .map((user) => (
            <option key={user.id} value={user.id}>
              {user.name} · {user.email}
            </option>
          ))}
      </Field>
      <Field label="Tên người nhận" name="fullName" required />
      <Field label="Số điện thoại" name="phone" type="tel" required />
      <Field label="Địa chỉ" name="address" required />
      <Field label="Ghi chú" name="note" as="textarea" />
      {lines.map((line) => (
        <div className="dash-form-grid" key={line}>
          <Field label="Sản phẩm" name={'product_' + line} as="select" required>
            <option value="">Chọn sản phẩm</option>
            {products.data
              ?.filter((item) => !item.isOutOfStock)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {currency(item.currentPrice)}
                </option>
              ))}
          </Field>
          <Field
            label="Số lượng"
            name={'qty_' + line}
            type="number"
            min="1"
            max="99"
            defaultValue="1"
            required
          />
          {lines.length > 1 && (
            <button
              type="button"
              className={dashButton}
              onClick={() => setLines(lines.filter((key) => key !== line))}
            >
              Bỏ dòng
            </button>
          )}
        </div>
      ))}
      <div className="dash-form-footer">
        <button
          type="button"
          className={dashButton}
          disabled={lines.length >= 50}
          onClick={() => setLines([...lines, Math.max(...lines) + 1])}
        >
          Thêm sản phẩm
        </button>
        <button className={dashPrimary} disabled={busy}>
          Tạo đơn COD
        </button>
      </div>
    </form>
  );
}

function SaleEditor({ order, busy, can, run }) {
  const id = '/admin/orders/' + order.id;
  const next = saleTransitions[order.status] || [];
  const payment = order.payment;
  const mayVerify =
    !payment.sepay &&
    order.status !== 'cancelled' &&
    (payment.method === 'cod'
      ? order.status === 'shipping' && payment.status === 'unpaid'
      : ['unpaid', 'pending_verification', 'failed'].includes(payment.status));
  return (
    <div className="mfc-admin-details dash-form">
      <p>
        {order.customerInfo?.phone} · {order.customerInfo?.address}
      </p>
      {order.customerInfo?.note && <p>{order.customerInfo.note}</p>}
      <ul>
        {order.items.map((item) => (
          <li key={item.id}>
            {item.title} × {item.qty} · {currency(item.currentPrice)}
          </li>
        ))}
      </ul>
      <p>
        {payment.method === 'cod' ? 'COD' : payment.sepay ? 'SePay' : 'Chuyển khoản cũ'} ·{' '}
        {paymentLabels[payment.status]}
      </p>
      {can('sales.manage') && ['pending', 'confirmed', 'processing'].includes(order.status) && (
        <details>
          <summary>Sửa thông tin giao hàng</summary>
          <form
            onSubmit={(event) => {
              const body = formValues(event);
              void run(id + '/delivery', 'PATCH', body);
            }}
          >
            <Field
              label="Họ tên người nhận"
              name="fullName"
              defaultValue={order.customerInfo.fullName}
              required
            />
            <Field
              label="Số điện thoại"
              name="phone"
              defaultValue={order.customerInfo.phone}
              required
            />
            <Field
              label="Địa chỉ"
              name="address"
              defaultValue={order.customerInfo.address}
              required
            />
            <Field label="Ghi chú" name="note" defaultValue={order.customerInfo.note ?? ''} />
            <button className={dashButton} disabled={busy}>
              Lưu giao hàng
            </button>
          </form>
        </details>
      )}
      <div className="mfc-commerce-actions">
        {can('sales.manage') &&
          next.map((status) => (
            <button
              key={status}
              type="button"
              className={status === 'cancelled' ? 'dash-button danger' : dashButton}
              disabled={busy}
              onClick={() => {
                if (
                  status !== 'cancelled' ||
                  window.confirm('Hủy đơn và hoàn lại số lượng đã giữ?')
                )
                  void run(id + '/status', 'PATCH', { status });
              }}
            >
              {saleLabels[status]}
            </button>
          ))}
      </div>
      {can('payments.verify') && (
        <div className="mfc-commerce-actions">
          {payment.proofs.map((proof) => (
            <button
              type="button"
              key={proof.id}
              className={dashButton}
              onClick={async () => {
                const result = await run(id + '/payment/proofs/' + proof.id, 'GET');
                if (result?.data.url) window.location.assign(result.data.url);
              }}
            >
              Tải minh chứng #{proof.id}
            </button>
          ))}
          {mayVerify && (
            <button
              type="button"
              className={dashPrimary}
              disabled={busy}
              onClick={() => {
                if (window.confirm('Bạn đã đối chiếu khoản tiền đã nhận?'))
                  void run(id + '/payment', 'PATCH', { status: 'paid' });
              }}
            >
              Xác nhận đã thanh toán
            </button>
          )}
          {payment.status === 'pending_verification' && (
            <button
              type="button"
              className={dashButton}
              disabled={busy}
              onClick={() => void run(id + '/payment', 'PATCH', { status: 'failed' })}
            >
              Từ chối minh chứng
            </button>
          )}
          {order.status === 'cancelled' && payment.status === 'paid' && (
            <button
              type="button"
              className={dashButton}
              disabled={busy}
              onClick={() => {
                if (window.confirm('Bạn đã thực hiện hoàn tiền ngoài hệ thống?'))
                  void run(id + '/payment', 'PATCH', { status: 'refunded' });
              }}
            >
              Ghi nhận đã hoàn tiền
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function RentalEditor({ order, busy, can, run }) {
  const next = rentalTransitions[order.status] || [];
  const [status, setStatus] = useState(next[0] || '');
  const endpoint = '/admin/rentals/' + order.id;
  return (
    <div className="mfc-admin-details dash-form">
      <p>
        Serial {order.serial || '—'} · Tiền thuê {currency(order.rental_amount)} · Cọc{' '}
        {currency(order.deposit_amount)}
      </p>
      <p>
        Đã thu {currency(order.deposit_received)} · Đã hoàn {currency(order.deposit_refunded)} · Phụ
        phí {currency(order.late_fee + order.damage_fee)}
      </p>
      <p>{order.rent_paid_at ? 'Đã thu tiền thuê' : 'Chưa thu tiền thuê'}</p>
      {can('payments.verify') &&
        !order.rent_paid_at &&
        !['pending', 'expired', 'cancelled'].includes(order.status) && (
          <button
            type="button"
            className={dashButton}
            disabled={busy}
            onClick={() => {
              if (window.confirm('Bạn đã nhận đủ số tiền thuê trên giao dịch này?'))
                void run(endpoint + '/payment', 'POST');
            }}
          >
            Ghi nhận tiền thuê
          </button>
        )}
      {order.history.map((event, index) => (
        <p key={event.at + index}>
          {event.type === 'rent_paid' ? 'Đã thu tiền thuê' : rentalLabels[event.type] || event.type}
          {event.notes ? ' · ' + event.notes : ''}
        </p>
      ))}
      {next.length > 0 && can('rentals.manage') && (
        <form
          onSubmit={(event) => {
            const body = formValues(event);
            for (const key of ['deposit_received', 'deposit_refunded', 'damage_fee'])
              if (key in body) body[key] = Number(body[key]);
            if (body.status !== 'cancelled' || window.confirm('Hủy lịch thuê này?'))
              void run(endpoint + '/status', 'PATCH', body);
          }}
        >
          <Field
            label="Trạng thái tiếp theo"
            name="status"
            as="select"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {next.map((value) => (
              <option value={value} key={value}>
                {rentalLabels[value]}
              </option>
            ))}
          </Field>
          {status === 'renting' && (
            <Field
              label="Tiền cọc đã nhận"
              name="deposit_received"
              type="number"
              min="0"
              defaultValue={order.deposit_amount}
              required
            />
          )}
          {status === 'returned' && (
            <Field
              label="Phí hư hỏng"
              name="damage_fee"
              type="number"
              min="0"
              defaultValue="0"
              required
            />
          )}
          {status === 'completed' && (
            <Field
              label="Tiền cọc đã hoàn"
              name="deposit_refunded"
              type="number"
              min="0"
              max={order.deposit_received}
              defaultValue={Math.max(0, order.deposit_received - order.damage_fee - order.late_fee)}
              required
            />
          )}
          <Field label="Tình trạng thiết bị hoặc ghi chú" name="notes" as="textarea" rows={2} />
          <button className={dashPrimary} disabled={busy}>
            Cập nhật lịch thuê
          </button>
        </form>
      )}
    </div>
  );
}
