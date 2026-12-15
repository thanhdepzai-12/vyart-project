import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Empty, ErrorMessage, Icon, Loader } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import useDesktopInstaller from '../../hooks/useDesktopInstaller';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import { currency } from '../../utils/shop';

export const softwareKinds = {
  free: 'Miễn phí',
  trial: 'Dùng thử',
  lifetime: 'Mua một lần',
  monthly: 'Theo tháng',
  yearly: 'Theo năm',
};

function planPeriod(plan) {
  if (plan.kind === 'monthly') {
    return plan.duration_days && plan.duration_days !== 30 ? `/ ${plan.duration_days} ngày` : '/ tháng';
  }
  if (plan.kind === 'yearly') {
    return plan.duration_days && plan.duration_days !== 365 ? `/ ${plan.duration_days} ngày` : '/ năm';
  }
  if (plan.kind === 'lifetime') return '/ trọn đời';
  if (plan.kind === 'trial' && plan.duration_days) return `/ ${plan.duration_days} ngày`;
  return '';
}

function planCopy(text) {
  if (typeof text !== 'string') return text;
  return text.replace(
    /\b(?:mã\s+access(?:\s+(?:key|token))?|access\s+(?:key|token))\b/gi,
    (_, position) => position === 0 ? 'Mã kích hoạt' : 'mã kích hoạt',
  );
}

function planDescription(plan) {
  if (typeof plan.description === 'string' && plan.description.trim()) {
    return planCopy(plan.description.trim());
  }
  switch (plan.kind) {
    case 'free':
      return 'Dùng thử quy trình cài đặt và kích hoạt Photo Booth.';
    case 'trial':
      return plan.duration_days
        ? `Dùng thử đầy đủ tính năng trong ${plan.duration_days} ngày.`
        : 'Dùng thử đầy đủ tính năng không giới hạn thời hạn.';
    case 'monthly':
      return 'Sử dụng VYART Photo Booth Desktop linh hoạt theo tháng.';
    case 'yearly':
      return 'Gói sử dụng Photo Booth Desktop theo năm.';
    case 'lifetime':
      return 'Dùng bản quyền lâu dài với một lần thanh toán.';
    default:
      return 'Gói bản quyền chính thức VYART Photo Booth Desktop.';
  }
}

function planFeatures(plan) {
  if (Array.isArray(plan.features) && plan.features.length > 0) {
    return plan.features.map(planCopy);
  }
  const defaults = [
    'Tự động cấp mã kích hoạt trong mục Phần mềm của tôi',
    'Lưu lịch sử giao dịch và quản lý mã tập trung trong Hồ sơ',
  ];
  if (plan.duration_days && plan.kind === 'trial') {
    defaults.push(`Thời hạn sử dụng ${plan.duration_days} ngày`);
  }
  return defaults;
}

export default function Software() {
  const canDownloadInstaller = useDesktopInstaller();
  const [busyPlanId, setBusyPlanId] = useState(null);
  const attempts = useRef(new Map());
  const { user } = useAuth();
  const { toast } = useShop();
  const location = useLocation();
  const navigate = useNavigate();
  const products = useApiResource('/software?slug=myfcam-photobooth-desktop');
  const software = products.data?.[0];
  const plans = [...(software?.plans ?? [])].sort(
    (a, b) => (a.price ?? 0) - (b.price ?? 0) || (a.id ?? 0) - (b.id ?? 0),
  );
  const softwareTitle = (software?.name || 'VYART Photo Booth Desktop').replace(/\bMYFCam\b/gi, 'VYART');
  const featuredId =
    plans.length >= 2
      ? (plans.find((item) => item.price > 0)?.id ?? plans[0]?.id)
      : plans[0]?.id;
  const gridColsClass =
    plans.length === 1
      ? ' mfc-sw-cols-1'
      : plans.length === 2
        ? ' mfc-sw-cols-2'
        : plans.length === 4
          ? ' mfc-sw-cols-4'
          : '';

  async function claimPlan(plan) {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    if (busyPlanId !== null) return;
    setBusyPlanId(plan.id);
    const key = attempts.current.get(plan.id) ?? crypto.randomUUID();
    attempts.current.set(plan.id, key);
    try {
      const { data } = await apiRequest('/software/purchases', {
        method: 'POST',
        body: { plan_id: plan.id, checkout_key: key },
      });
      attempts.current.delete(plan.id);
      toast(
        data.status === 'paid'
          ? 'Đã cấp mã kích hoạt. Xem mã trong mục Phần mềm của tôi.'
          : 'Đã tạo mã QR thanh toán.',
        'success',
      );
      navigate(
        data.status === 'unpaid'
          ? `/checkout/payment?type=software&id=${data.id}`
          : '/profile?tab=software#software-licenses',
      );
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusyPlanId(null);
    }
  }

  return (
    <div className={`mfc-sw-page mfc-sw-pricing-page${plans.length > 4 ? ' is-multi-row' : ''}`}>
      <div className={`container mfc-sw-container${plans.length === 4 ? ' is-wide' : ''}`}>
        <header className="mfc-sw-hero-head">
          <h1 className="mfc-sw-hero-title">{softwareTitle}</h1>
          <p className="mfc-sw-hero-subtitle">
            Chọn gói để nhận mã kích hoạt ứng dụng.{' '}
            {canDownloadInstaller ? 'Bạn có thể tải bộ cài riêng.' : 'Ứng dụng Photo Booth chạy trên máy tính.'}
          </p>
          {canDownloadInstaller && <Link className="btn btn-outline" to="/download">Tải bộ cài</Link>}
        </header>

        {products.loading ? <Loader /> : products.error ? <ErrorMessage error={products.error} /> : !software ? (
          <Empty>Chưa có gói kích hoạt nào được phát hành.</Empty>
        ) : !plans.length ? (
          <Empty>Hiện chưa có gói kích hoạt nào đang mở bán.</Empty>
        ) : (
          <div className={`mfc-sw-pricing-grid${gridColsClass}`}>
            {plans.map((plan) => {
              const free = Number(plan.price) === 0;
              const period = planPeriod(plan);
              const description = planDescription(plan);
              const features = planFeatures(plan);
              const isFeatured = plan.id === featuredId;
              const isSubmitting = busyPlanId === plan.id;

              return (
                <section
                  key={plan.id}
                  className={`mfc-sw-plan-card${isFeatured ? ' is-featured' : ''}`}
                >
                  <div className="mfc-sw-plan-inner">
                    <div className="mfc-sw-plan-top">
                      <h2 className="mfc-sw-plan-name">
                        {plan.name ? planCopy(plan.name) : softwareKinds[plan.kind] || 'Gói phần mềm'}
                      </h2>
                      <div className="mfc-sw-plan-price-row">
                        <strong className="mfc-sw-plan-price">
                          {free ? 'Miễn phí' : currency(plan.price)}
                        </strong>
                        {period && <span className="mfc-sw-plan-period">{period}</span>}
                      </div>
                      <p className="mfc-sw-plan-tagline">{description}</p>
                    </div>

                    <ul className="mfc-sw-feature-list">
                      {features.map((feature, index) => (
                        <li key={`${plan.id}-feature-${index}`}>
                          <span className="mfc-sw-check-dot" aria-hidden="true">
                            <Icon name="check" />
                          </span>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      className="mfc-sw-buy-btn"
                      disabled={busyPlanId !== null}
                      onClick={() => void claimPlan(plan)}
                    >
                      {isSubmitting
                        ? 'Đang tạo giao dịch…'
                        : free
                          ? 'Nhận mã miễn phí'
                          : 'Mua gói kích hoạt'}
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
