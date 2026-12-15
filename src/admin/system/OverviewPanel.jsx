import { useEffect, useMemo, useState } from 'react';
import { Icon, Loader, Status } from '../../components/common/UI';
import { adminService } from '../../services/adminService';
import { currency, formatDate, statuses } from '../../utils/shop';

const PERIOD_LABELS = {
  day: 'Hôm nay',
  month: 'Tháng này',
  year: 'Năm nay',
};

const ORDER_STATUS_ORDER = ['pending', 'confirmed', 'processing', 'shipping', 'completed', 'cancelled'];

const PAYMENT_STATUS_META = {
  paid: { label: 'Đã thanh toán', tone: 'green' },
  pending_verification: { label: 'Chờ duyệt TT', tone: 'orange' },
  unpaid: { label: 'Chưa thanh toán', tone: 'muted' },
  failed: { label: 'Thanh toán lỗi', tone: 'red' },
};

function formatCompactVnd(value) {
  const num = Number(value || 0);
  if (!num) return '0';
  if (Math.abs(num) >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}tỷ`;
  }
  if (Math.abs(num) >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}tr`;
  }
  if (Math.abs(num) >= 1_000) {
    return `${Math.round(num / 1_000)}k`;
  }
  return String(Math.round(num));
}

function formatUpdatedTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

export default function AdminAnalyticsPanel() {
  const [period, setPeriod] = useState('month');
  const [reloadTick, setReloadTick] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    adminService
      .getDashboardOverview(period, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải thống kê từ Laravel Backend.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [period, reloadTick]);

  const months = useMemo(() => (Array.isArray(data?.months_6) ? data.months_6 : []), [data]);
  const rev = data?.revenue || {};
  const financeVisible = data?.finance_visible !== false;
  const totalActual = Number(rev.total_actual_revenue || 0);
  const salesRev = Number(rev.sales_revenue || 0);
  const softwareRev = Number(rev.software_revenue || 0);
  const legacyRevenue = Number(rev.rental_revenue || 0);
  const unpaidValue = Number(rev.unpaid_order_value || 0);
  const depositsHeld = Number(rev.refundable_deposits_held || 0);
  const showDeposits = financeVisible && depositsHeld > 0;

  const { maxMonth, sixMonthTotal, peakMonth, hasBreakdownSeries } = useMemo(() => {
    const totals = months.map((m) => Number(m.total || 0));
    const max = Math.max(1, ...totals);
    const sum = totals.reduce((acc, val) => acc + val, 0);
    let peak = null;
    for (const m of months) {
      if (!peak || Number(m.total || 0) > Number(peak.total || 0)) peak = m;
    }
    const breakdown = months.some(
      (m) => Number(m.sales || 0) > 0 || Number(m.software || 0) > 0,
    );
    return { maxMonth: max, sixMonthTotal: sum, peakMonth: peak, hasBreakdownSeries: breakdown };
  }, [months]);

  const ordersByStatus = useMemo(() => {
    const raw = Array.isArray(data?.orders_by_status) ? data.orders_by_status : [];
    const byKey = new Map(raw.map((row) => [row.status, row]));
    const ordered = [];
    for (const key of ORDER_STATUS_ORDER) {
      if (byKey.has(key)) ordered.push(byKey.get(key));
    }
    for (const row of raw) {
      if (!ORDER_STATUS_ORDER.includes(row.status)) ordered.push(row);
    }
    return ordered;
  }, [data]);

  const totalOrderCount = useMemo(
    () => ordersByStatus.reduce((acc, row) => acc + Number(row.count || 0), 0),
    [ordersByStatus],
  );

  const recentOrders = Array.isArray(data?.recent_orders) ? data.recent_orders : [];
  const lowStockProducts = Array.isArray(data?.inventory?.low_stock_products)
    ? data.inventory.low_stock_products
    : [];
  const topProducts = Array.isArray(data?.top_products) ? data.top_products : [];
  const maxTopUnits = Math.max(1, ...topProducts.map((p) => Number(p.units_sold || 0)));

  const sessionsTotal = Number(data?.photobooth?.sessions_period || 0);
  const sessionsCompleted = Number(data?.photobooth?.completed_sessions_period || 0);
  const completionPct = sessionsTotal > 0 ? Math.round((sessionsCompleted / sessionsTotal) * 100) : null;

  const revenueMixTotal = Math.max(
    1,
    Math.max(0, salesRev) + Math.max(0, softwareRev) + Math.max(0, legacyRevenue),
  );
  const salesShare = totalActual > 0 ? Math.round((Math.max(0, salesRev) / revenueMixTotal) * 100) : 0;
  const softwareShare =
    totalActual > 0 ? Math.round((Math.max(0, softwareRev) / revenueMixTotal) * 100) : 0;
  const legacyShare =
    totalActual > 0 && legacyRevenue > 0
      ? Math.max(0, 100 - salesShare - softwareShare)
      : 0;

  const updatedLabel = formatUpdatedTime(data?.generated_at);

  return (
    <div className="mfc-ov">
      {/* Top Control Strip */}
      <section className="dash-panel mfc-ov-toolbar" aria-label="Bộ lọc thống kê tổng quan">
        <div className="mfc-ov-toolbar-copy">
          <h2>Thống kê tổng hợp hệ thống (MySQL)</h2>
          <p>
            Theo dõi doanh thu thực nhận, đơn chưa thanh toán và tình hình tồn kho.
            {updatedLabel && (
              <span className="mfc-ov-updated">
                <Icon name="clock" /> Cập nhật {updatedLabel}
              </span>
            )}
          </p>
        </div>
        <div className="mfc-ov-toolbar-controls">
          <div className="mfc-ov-period-field">
            <Icon name="calendar-days" />
            <select
              aria-label="Kỳ thống kê"
              className="mfc-ov-select"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="day">Hôm nay</option>
              <option value="month">Tháng này</option>
              <option value="year">Năm nay</option>
            </select>
          </div>
          <button
            type="button"
            className="dash-button secondary mfc-ov-refresh-btn"
            disabled={loading}
            onClick={() => setReloadTick((n) => n + 1)}
            aria-label="Làm mới số liệu tổng quan"
          >
            <Icon name="arrows-rotate" className={loading ? 'fa-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </section>

      {loading && !data ? (
        <div className="dash-panel">
          <Loader text="Đang tổng hợp dữ liệu thực từ MySQL..." />
        </div>
      ) : error && !data ? (
        <div className="dash-panel">
          <div className="dash-error-note" role="alert">
            <Icon name="circle-exclamation" /> {error}
          </div>
        </div>
      ) : (
        <div
          className={`mfc-ov-body${loading ? ' dash-refreshing' : ''}`}
          aria-busy={loading || undefined}
        >
          {error && (
            <div className="dash-error-note" role="alert">
              <Icon name="circle-exclamation" /> {error}
            </div>
          )}

          {/* Row 1: Primary Executive KPI Strip */}
          <section
            className={`mfc-ov-kpi-primary${
              !financeVisible
                ? ' is-single'
                : showDeposits
                  ? ' is-four'
                  : ' is-three'
            }`}
            aria-label="Chỉ số doanh thu và buồng chụp"
          >
            {financeVisible && (
              <>
                <article className="dash-panel mfc-ov-kpi is-hero">
                  <div className="mfc-ov-kpi-head">
                    <span className="mfc-ov-kpi-label">Tổng doanh thu thực nhận</span>
                    <span className="mfc-ov-kpi-icon is-gold">
                      <Icon name="coins" />
                    </span>
                  </div>
                  <div className="mfc-ov-kpi-value-row">
                    <strong className="mfc-ov-kpi-value is-hero-value">
                      {currency(totalActual)}
                    </strong>
                    <span className="mfc-ov-period-pill">{PERIOD_LABELS[period] || 'Tháng này'}</span>
                  </div>
                  <div className="mfc-ov-mix-track" aria-hidden="true">
                    {totalActual > 0 ? (
                      <>
                        {salesShare > 0 && (
                          <span className="mfc-ov-mix-seg is-sales" style={{ width: `${salesShare}%` }} />
                        )}
                        {softwareShare > 0 && (
                          <span className="mfc-ov-mix-seg is-software" style={{ width: `${softwareShare}%` }} />
                        )}
                        {legacyShare > 0 && (
                          <span className="mfc-ov-mix-seg is-legacy" style={{ width: `${legacyShare}%` }} />
                        )}
                      </>
                    ) : (
                      <span className="mfc-ov-mix-seg is-empty" style={{ width: '100%' }} />
                    )}
                  </div>
                  <small className="mfc-ov-kpi-sub">
                    Bán: {currency(salesRev)} · Phần mềm: {currency(softwareRev)}
                    {legacyRevenue !== 0 && <> · Đơn cũ: {currency(legacyRevenue)}</>}
                  </small>
                </article>

                <article className="dash-panel mfc-ov-kpi">
                  <div className="mfc-ov-kpi-head">
                    <span className="mfc-ov-kpi-label">Giá trị đơn chưa thanh toán</span>
                    <span className="mfc-ov-kpi-icon is-amber">
                      <Icon name="wallet" />
                    </span>
                  </div>
                  <strong className="mfc-ov-kpi-value">{currency(unpaidValue)}</strong>
                  <small className="mfc-ov-kpi-sub">Chưa ghi nhận vào doanh thu thực</small>
                </article>

                {showDeposits && (
                  <article className="dash-panel mfc-ov-kpi">
                    <div className="mfc-ov-kpi-head">
                      <span className="mfc-ov-kpi-label">Tiền đặt cọc đang giữ</span>
                      <span className="mfc-ov-kpi-icon is-blue">
                        <Icon name="shield-halved" />
                      </span>
                    </div>
                    <strong className="mfc-ov-kpi-value">{currency(depositsHeld)}</strong>
                    <small className="mfc-ov-kpi-sub">Tách biệt hoàn toàn khỏi doanh thu</small>
                  </article>
                )}
              </>
            )}

            <article className="dash-panel mfc-ov-kpi">
              <div className="mfc-ov-kpi-head">
                <span className="mfc-ov-kpi-label">Buồng chụp ảnh</span>
                <span className="mfc-ov-kpi-icon is-green">
                  <Icon name="camera" />
                </span>
              </div>
              <div className="mfc-ov-kpi-value-row">
                <strong className="mfc-ov-kpi-value">{sessionsCompleted}</strong>
                {completionPct !== null && (
                  <span className="mfc-ov-rate-pill">{completionPct}% hoàn thành</span>
                )}
              </div>
              <small className="mfc-ov-kpi-sub">
                Phiên hoàn thành / {sessionsTotal} lượt · {Number(data?.photobooth?.active_frames || 0)} khung bật
              </small>
            </article>
          </section>

          {/* Row 2: Secondary Operational Counters (3 balanced columns) */}
          <section className="mfc-ov-kpi-ops" aria-label="Chỉ số vận hành">
            <article className="dash-panel mfc-ov-op-card">
              <span className="mfc-ov-kpi-icon is-gold">
                <Icon name="boxes-stacked" />
              </span>
              <div className="mfc-ov-op-copy">
                <span className="mfc-ov-kpi-label">Danh mục &amp; Sản phẩm</span>
                <strong>{Number(data?.inventory?.active_products || 0)}</strong>
                <small>
                  {Number(data?.inventory?.categories_count || 0)} danh mục ·{' '}
                  {Number(data?.inventory?.brands_count || 0)} thương hiệu
                </small>
              </div>
            </article>

            <article className="dash-panel mfc-ov-op-card">
              <span className="mfc-ov-kpi-icon is-blue">
                <Icon name="key" />
              </span>
              <div className="mfc-ov-op-copy">
                <span className="mfc-ov-kpi-label">Phần mềm &amp; License</span>
                <strong>{Number(data?.software?.active_licenses || 0)}</strong>
                <small>
                  {data?.software?.module_ready
                    ? `${Number(data?.software?.expiring_subscriptions || 0)} subscription sắp hết hạn`
                    : 'Chờ kích hoạt bảng Phase 6 (Software)'}
                </small>
              </div>
            </article>

            <article className="dash-panel mfc-ov-op-card">
              <span className="mfc-ov-kpi-icon is-green">
                <Icon name="users" />
              </span>
              <div className="mfc-ov-op-copy">
                <span className="mfc-ov-kpi-label">Tài khoản &amp; Nhật ký 24h</span>
                <strong>{Number(data?.users?.total || 0)}</strong>
                <small>
                  {Number(data?.users?.customers || 0)} khách · {Number(data?.users?.admins || 0)}{' '}
                  quản trị viên · {Number(data?.recent_audit_count || 0)} log 24h
                </small>
              </div>
            </article>
          </section>

          {/* Row 3: 6-Month Revenue Chart + Order Status Pipeline */}
          <section
            className={`mfc-ov-split${!financeVisible ? ' is-single' : ''}`}
            aria-label="Biểu đồ doanh thu và trạng thái đơn hàng"
          >
            {financeVisible && (
              <div className="dash-panel mfc-ov-chart-panel">
                <div className="mfc-ov-panel-head">
                  <div>
                    <h3>Biểu đồ doanh thu thực nhận 6 tháng (VND)</h3>
                    <p>Chỉ tính giao dịch đã xác nhận thanh toán trong từng tháng.</p>
                  </div>
                  <div className="mfc-ov-chart-meta">
                    <div className="mfc-ov-mini-stat">
                      <span>Tổng 6 tháng</span>
                      <strong>{currency(sixMonthTotal)}</strong>
                    </div>
                    {peakMonth && Number(peakMonth.total || 0) > 0 && (
                      <div className="mfc-ov-mini-stat">
                        <span>Cao nhất ({peakMonth.label})</span>
                        <strong>{formatCompactVnd(peakMonth.total)}</strong>
                      </div>
                    )}
                  </div>
                </div>

                {months.length === 0 ? (
                  <p className="mfc-ov-empty">Chưa có dữ liệu doanh thu 6 tháng gần nhất.</p>
                ) : (
                  <>
                    <div className="mfc-ov-chart-stage">
                      <div className="mfc-ov-y-axis" aria-hidden="true">
                        <span>{formatCompactVnd(maxMonth)}</span>
                        <span>{formatCompactVnd(Math.round(maxMonth / 2))}</span>
                        <span>0</span>
                      </div>
                      <div className="mfc-ov-bars-area">
                        <div className="mfc-ov-gridlines" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <div className="mfc-ov-bars">
                          {months.map((m, idx) => {
                            const total = Number(m.total || 0);
                            const pct = total > 0 ? Math.max(5, (total / maxMonth) * 100) : 2;
                            const isLatest = idx === months.length - 1;
                            const mSales = Number(m.sales || 0);
                            const mSoftware = Number(m.software || 0);
                            const mSoftwareRatio =
                              hasBreakdownSeries && total > 0 ? Math.round((mSoftware / total) * 100) : 0;
                            const tooltipParts = [`${m.label}: ${currency(total)}`];
                            if (mSales > 0) tooltipParts.push(`Bán hàng: ${currency(mSales)}`);
                            if (mSoftware > 0) tooltipParts.push(`Phần mềm: ${currency(mSoftware)}`);

                            return (
                              <div
                                className={`mfc-ov-bar-col${isLatest ? ' is-latest' : ''}`}
                                key={m.key}
                              >
                                <span className="mfc-ov-bar-val">
                                  {total > 0 ? formatCompactVnd(total) : '0'}
                                </span>
                                <div className="mfc-ov-bar-track">
                                  <div
                                    className={`mfc-ov-bar-fill${total === 0 ? ' is-zero' : ''}`}
                                    style={{ height: `${pct}%` }}
                                    title={tooltipParts.join(' · ')}
                                  >
                                    {mSoftwareRatio > 0 && (
                                      <span
                                        className="mfc-ov-bar-software"
                                        style={{ height: `${mSoftwareRatio}%` }}
                                      />
                                    )}
                                  </div>
                                </div>
                                <small className="mfc-ov-bar-label">{m.label}</small>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {hasBreakdownSeries && (
                      <div className="mfc-ov-chart-legend" aria-hidden="true">
                        <span>
                          <i className="mfc-ov-dot is-sales" /> Đơn hàng bán lẻ
                        </span>
                        <span>
                          <i className="mfc-ov-dot is-software" /> Phần mềm Photo Booth
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="dash-panel mfc-ov-status-panel">
              <div className="mfc-ov-panel-head">
                <div>
                  <h3>Phân bổ đơn hàng</h3>
                  <p>Tổng hợp toàn bộ đơn hàng theo trạng thái xử lý.</p>
                </div>
                <span className="mfc-ov-count-badge">{totalOrderCount} đơn</span>
              </div>

              {ordersByStatus.length === 0 ? (
                <p className="mfc-ov-empty">Chưa có đơn hàng nào được ghi nhận.</p>
              ) : (
                <>
                  <div className="mfc-ov-status-bar" aria-hidden="true">
                    {ordersByStatus.map((row) => {
                      const [, color] = statuses[row.status] || [row.status, 'default'];
                      const width =
                        totalOrderCount > 0
                          ? Math.max(3, (Number(row.count || 0) / totalOrderCount) * 100)
                          : 0;
                      return (
                        <span
                          key={row.status}
                          className={`mfc-ov-status-seg is-${color}`}
                          style={{ width: `${width}%` }}
                        />
                      );
                    })}
                  </div>
                  <ul className="mfc-ov-status-list">
                    {ordersByStatus.map((row) => {
                      const [label, color] = statuses[row.status] || [row.status, 'default'];
                      const share =
                        totalOrderCount > 0
                          ? Math.round((Number(row.count || 0) / totalOrderCount) * 100)
                          : 0;
                      return (
                        <li key={row.status} className="mfc-ov-status-row">
                          <span className="mfc-ov-status-name">
                            <i className={`mfc-ov-dot is-${color}`} aria-hidden="true" />
                            <span>{label}</span>
                          </span>
                          <span className="mfc-ov-status-metrics">
                            <strong>{Number(row.count || 0)}</strong>
                            <small>({share}%)</small>
                            {financeVisible && row.total_amount !== undefined && (
                              <span className="mfc-ov-status-amount">
                                {currency(row.total_amount || 0)}
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          </section>

          {/* Row 4: Recent Orders + Low Stock & Top Products */}
          <section className="mfc-ov-bottom-grid" aria-label="Đơn hàng gần đây và cảnh báo tồn kho">
            <div className="dash-panel mfc-ov-orders-panel">
              <div className="mfc-ov-panel-head">
                <div>
                  <h3>Đơn hàng gần đây</h3>
                  <p>Các đơn mới nhất kèm trạng thái giao nhận và thanh toán.</p>
                </div>
                <span className="mfc-ov-count-badge">{recentOrders.length} mới nhất</span>
              </div>

              {recentOrders.length === 0 ? (
                <p className="mfc-ov-empty">Chưa có đơn hàng nào gần đây.</p>
              ) : (
                <div className="mfc-ov-table-wrap">
                  <table className="mfc-ov-table">
                    <thead>
                      <tr>
                        <th>Mã đơn</th>
                        <th>Trạng thái</th>
                        <th>Thanh toán</th>
                        {financeVisible && <th className="is-num">Tổng tiền</th>}
                        <th className="is-num">Ngày tạo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentOrders.map((order) => {
                        const payMeta = PAYMENT_STATUS_META[order.payment_status] || {
                          label: order.payment_status || 'Chưa rõ',
                          tone: 'muted',
                        };
                        return (
                          <tr key={order.id}>
                            <td>
                              <code className="mfc-ov-code">{order.code || `#${order.id}`}</code>
                            </td>
                            <td>
                              <Status value={order.status} />
                            </td>
                            <td>
                              <span className={`mfc-ov-pay-pill is-${payMeta.tone}`}>
                                {payMeta.label}
                              </span>
                            </td>
                            {financeVisible && (
                              <td className="is-num mfc-ov-money">
                                {currency(order.total_amount || 0)}
                              </td>
                            )}
                            <td className="is-num mfc-ov-date">{formatDate(order.created_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mfc-ov-side-stack">
              <div className="dash-panel mfc-ov-stock-panel">
                <div className="mfc-ov-panel-head">
                  <div>
                    <h3>Cảnh báo sắp hết hàng (≤ {data?.inventory?.low_stock_threshold ?? 5})</h3>
                    <p>Sản phẩm đang bán có tồn kho dưới ngưỡng an toàn.</p>
                  </div>
                  <span
                    className={`mfc-ov-alert-badge${
                      lowStockProducts.length === 0 ? ' is-ok' : ' is-warn'
                    }`}
                  >
                    {lowStockProducts.length === 0
                      ? 'Ổn định'
                      : `${lowStockProducts.length} cần nhập`}
                  </span>
                </div>

                {lowStockProducts.length === 0 ? (
                  <p className="mfc-ov-empty">Chưa có sản phẩm dưới ngưỡng tồn kho cảnh báo.</p>
                ) : (
                  <div className="mfc-ov-table-wrap">
                    <table className="mfc-ov-table">
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Sản phẩm</th>
                          <th className="is-num">Tồn</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lowStockProducts.map((item) => {
                          const qty = Number(item.stock_quantity ?? 0);
                          return (
                            <tr key={item.id}>
                              <td>
                                <code className="mfc-ov-code">{item.sku}</code>
                              </td>
                              <td className="mfc-ov-prod-name">{item.name}</td>
                              <td className="is-num">
                                <span
                                  className={`mfc-ov-stock-pill${
                                    qty <= 0 ? ' is-empty' : ' is-low'
                                  }`}
                                >
                                  {qty}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="dash-panel mfc-ov-top-panel">
                <div className="mfc-ov-panel-head">
                  <div>
                    <h3>Sản phẩm bán chạy</h3>
                    <p>Xếp hạng theo số lượng sản phẩm từ đơn đã hoàn tất.</p>
                  </div>
                  <span className="mfc-ov-kpi-icon is-gold">
                    <Icon name="ranking-star" />
                  </span>
                </div>

                {topProducts.length === 0 ? (
                  <p className="mfc-ov-empty">Chưa có dữ liệu sản phẩm bán chạy.</p>
                ) : (
                  <ol className="mfc-ov-top-list">
                    {topProducts.map((item, index) => {
                      const units = Number(item.units_sold || 0);
                      const pct = Math.max(6, Math.round((units / maxTopUnits) * 100));
                      return (
                        <li key={`${item.name}-${index}`} className="mfc-ov-top-item">
                          <div className="mfc-ov-top-row">
                            <span className="mfc-ov-top-rank">#{index + 1}</span>
                            <span className="mfc-ov-top-name">{item.name}</span>
                            <strong className="mfc-ov-top-units">{units} sp</strong>
                          </div>
                          <div className="mfc-ov-top-bar" aria-hidden="true">
                            <span style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
