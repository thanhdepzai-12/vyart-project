import { useEffect, useState } from 'react';
import { Icon, Loader } from '../../components/UI';
import { PanelHeading } from '../Shared';
import { adminService } from '../../services/adminService';
import { currency } from '../../utils/shop';

export default function AdminAnalyticsPanel() {
  const [period, setPeriod] = useState('month');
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
  }, [period]);

  const months = data?.months_6 || [];
  const maxMonth = Math.max(1, ...months.map((m) => Number(m.total || 0)));
  const rev = data?.revenue || {};
  const financeVisible = data?.finance_visible !== false;

  return (
    <div className="pba-stack">
      <div className="dash-panel">
        <PanelHeading
          title="Thống kê tổng hợp hệ thống (MySQL)"
          subtitle="Phân tách rõ doanh thu thực nhận, đơn hàng chưa thanh toán và tiền đặt cọc cho thuê có thể hoàn trả."
        >
          <select
            aria-label="Kỳ thống kê"
            className="pba-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="day">Hôm nay</option>
            <option value="month">Tháng này</option>
            <option value="year">Năm nay</option>
          </select>
        </PanelHeading>

        {loading && !data ? (
          <Loader text="Đang tổng hợp dữ liệu thực từ MySQL..." />
        ) : error && !data ? (
          <div className="dash-error-note" role="alert">
            <Icon name="circle-exclamation" /> {error}
          </div>
        ) : (
          <div className={loading ? 'dash-refreshing' : undefined} aria-busy={loading || undefined}>
            {error && (
              <div className="dash-error-note" role="alert">
                <Icon name="circle-exclamation" /> {error}
              </div>
            )}
            <div className="pba-kpi-grid">
              {financeVisible && (
                <>
                  <div className="pba-kpi-card">
                    <span>Tổng doanh thu thực nhận</span>
                    <strong>{currency(rev.total_actual_revenue || 0)}</strong>
                    <small>
                      Bán: {currency(rev.sales_revenue || 0)} · Thuê:{' '}
                      {currency(rev.rental_revenue || 0)} · Phần mềm:{' '}
                      {currency(rev.software_revenue || 0)}
                    </small>
                  </div>
                  <div className="pba-kpi-card">
                    <span>Giá trị đơn chưa thanh toán</span>
                    <strong>{currency(rev.unpaid_order_value || 0)}</strong>
                    <small>Chưa ghi nhận vào doanh thu thực</small>
                  </div>
                  <div className="pba-kpi-card">
                    <span>Tiền đặt cọc đang giữ</span>
                    <strong>{currency(rev.refundable_deposits_held || 0)}</strong>
                    <small>Tách biệt hoàn toàn khỏi doanh thu</small>
                  </div>
                </>
              )}
              <div className="pba-kpi-card">
                <span>Photo Booth Studio</span>
                <strong>{Number(data?.photobooth?.completed_sessions_period || 0)}</strong>
                <small>
                  Phiên hoàn thành / {Number(data?.photobooth?.sessions_period || 0)} lượt ·{' '}
                  {Number(data?.photobooth?.active_frames || 0)} khung bật
                </small>
              </div>
            </div>

            <div className="pba-kpi-grid">
              <div className="pba-kpi-card">
                <span>Danh mục &amp; Sản phẩm</span>
                <strong>{Number(data?.inventory?.active_products || 0)}</strong>
                <small>
                  {Number(data?.inventory?.categories_count || 0)} danh mục ·{' '}
                  {Number(data?.inventory?.brands_count || 0)} thương hiệu
                </small>
              </div>
              <div className="pba-kpi-card">
                <span>Thiết bị cho thuê</span>
                <strong>{Number(data?.rentals?.active_count || 0)}</strong>
                <small>
                  {data?.rentals?.module_ready
                    ? `${Number(data?.rentals?.due_soon_count || 0)} đơn sắp đến hạn trả`
                    : 'Chờ kích hoạt bảng Phase 5 (Rentals)'}
                </small>
              </div>
              <div className="pba-kpi-card">
                <span>Phần mềm &amp; License</span>
                <strong>{Number(data?.software?.active_licenses || 0)}</strong>
                <small>
                  {data?.software?.module_ready
                    ? `${Number(data?.software?.expiring_subscriptions || 0)} subscription sắp hết hạn`
                    : 'Chờ kích hoạt bảng Phase 6 (Software)'}
                </small>
              </div>
              <div className="pba-kpi-card">
                <span>Tài khoản &amp; Nhật ký 24h</span>
                <strong>{Number(data?.users?.total || 0)}</strong>
                <small>
                  {Number(data?.users?.customers || 0)} khách · {Number(data?.users?.staff || 0)}{' '}
                  nhân viên · {Number(data?.recent_audit_count || 0)} log 24h
                </small>
              </div>
            </div>

            <div className="pba-stats-split">
              {financeVisible && (
                <div className="pba-chart-box">
                  <h3>Biểu đồ doanh thu thực nhận 6 tháng (VND)</h3>
                  <div className="pba-bars">
                    {months.map((m) => (
                      <div className="pba-bar-col" key={m.key}>
                        <div className="pba-bar-track">
                          <div
                            className="pba-bar-completed"
                            style={{
                              height: `${Math.max(4, (Number(m.total || 0) / maxMonth) * 100)}%`,
                            }}
                            title={`${m.label}: ${currency(m.total || 0)}`}
                          />
                        </div>
                        <small>{m.label}</small>
                        <strong>{m.total ? `${Math.round(m.total / 1000)}k` : '0'}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pba-top-frames">
                <h3>Cảnh báo sắp hết hàng (≤ {data?.inventory?.low_stock_threshold ?? 5})</h3>
                {(data?.inventory?.low_stock_products || []).length === 0 ? (
                  <p className="muted-text">Chưa có sản phẩm dưới ngưỡng tồn kho cảnh báo.</p>
                ) : (
                  <table className="pba-table">
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Sản phẩm</th>
                        <th>Tồn</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.inventory.low_stock_products.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <code>{item.sku}</code>
                          </td>
                          <td>{item.name}</td>
                          <td>
                            <strong>{item.stock_quantity}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
