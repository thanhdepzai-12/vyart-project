import { Suspense, useEffect } from 'react';
import { Link, Navigate, Outlet, parsePath, Route, Routes, useLocation } from 'react-router-dom';
import Layout from '../components/layout/Layout';
import { ErrorMessage, Loader } from '../components/common/UI';
import useDesktopInstaller from '../hooks/useDesktopInstaller';
import { useAuth } from '../state/AuthContext';
import { legacyRoutes, preloadRoute, routeComponents } from './routeModules';

const {
  '/': Home,
  '/products': Products,
  '/product-detail': ProductDetail,
  '/login': Login,
  '/checkout': Checkout,
  '/checkout/payment': CheckoutPayment,
  '/profile': Profile,
  '/admin': Admin,
  '/admin/photobooth': AdminPhotoBoothRoute,
  '/about': About,
  '/success': Success,
  '/photobooth': PhotoBooth,
  '/photobooth/studio': PhotoBoothStudio,
  '/photobooth/result': PhotoBoothResult,
  '/software': Software,
  '/download': Download,
  '/404': NotFound,
} = routeComponents;

const ROUTE_TITLES = {
  '/': 'Máy ảnh, ống kính và phụ kiện',
  '/products': 'Sản phẩm',
  '/product-detail': 'Chi tiết sản phẩm',
  '/photobooth': 'Buồng chụp ảnh',
  '/photobooth/studio': 'Phòng chụp ảnh',
  '/photobooth/result': 'Ảnh đã chụp',
  '/login': 'Đăng nhập',
  '/register': 'Đăng ký',
  '/checkout': 'Thanh toán',
  '/checkout/payment': 'Thanh toán chuyển khoản',
  '/software': 'Phần mềm Photo Booth',
  '/download': 'Tải ứng dụng',
  '/profile': 'Hồ sơ',
  '/admin': 'Quản trị',
  '/admin/photobooth/frames': 'Quản trị buồng chụp',
  '/admin/photobooth/frames/create': 'Thêm khung ảnh',
  '/admin/photobooth/categories': 'Danh mục khung ảnh',
  '/about': 'Giới thiệu VYART',
  '/success': 'Đặt hàng thành công',
};

function LegacyRoute({ to }) {
  const { search, hash } = useLocation();
  const destination = parsePath(to);
  if (!destination.search) return <Navigate replace to={`${to}${search}${hash}`} />;

  const params = new URLSearchParams(search);
  new URLSearchParams(destination.search).forEach((value, key) => params.set(key, value));
  return <Navigate replace to={{ pathname: destination.pathname, search: params.toString(), hash }} />;
}

function ProtectedRoute({ admin = false }) {
  const { user, role, loading, error } = useAuth();
  const location = useLocation();

  if (loading) return <Loader text="Đang kiểm tra phiên đăng nhập…" />;
  if (error) return <ErrorMessage error={error} />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (admin && role !== 'admin') {
    return (
      <div className="empty-state" role="alert">
        <h2>Bạn không có quyền truy cập trang quản trị.</h2>
        <Link className="btn btn-gold" to="/">
          Về trang chủ
        </Link>
      </div>
    );
  }
  return <Outlet />;
}

function DesktopDownloadRoute() {
  return useDesktopInstaller() ? <ProtectedRoute /> : <Navigate replace to="/software" />;
}

function RouteEffects() {
  const location = useLocation();

  useEffect(() => {
    function warmLink(event) {
      const link = event.target instanceof Element && event.target.closest('a[href]');
      if (!link || link.hasAttribute('download') || link.origin !== window.location.origin) return;
      if (navigator.connection?.saveData || navigator.connection?.effectiveType?.endsWith('2g')) {
        return;
      }
      if (link.pathname === window.location.pathname && link.search === window.location.search) {
        return;
      }
      preloadRoute(link);
    }
    document.addEventListener('pointerover', warmLink, { passive: true });
    document.addEventListener('focusin', warmLink);
    return () => {
      document.removeEventListener('pointerover', warmLink);
      document.removeEventListener('focusin', warmLink);
    };
  }, []);

  useEffect(() => {
    const resolvedTitle =
      (location.pathname === '/profile' && new URLSearchParams(location.search).get('tab') === 'photos'
        ? 'Thư viện ảnh đã chụp'
        : ROUTE_TITLES[location.pathname]) ||
      (location.pathname.startsWith('/admin/photobooth/frames/')
        ? 'Chỉnh sửa khung ảnh'
        : 'Không tìm thấy trang');
    document.title = `VYART | ${resolvedTitle}`;

    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }

    function scrollToAnchor() {
      const anchor = document.getElementById(id);
      anchor?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return Boolean(anchor);
    }

    if (scrollToAnchor()) return;
    const observer = new MutationObserver(() => {
      if (scrollToAnchor()) observer.disconnect();
    });
    observer.observe(document.getElementById('root') || document.body, {
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [location]);

  return null;
}

export default function AppRoutes() {
  return (
    <>
      <RouteEffects />
      <Suspense fallback={<Loader />}>
        <Routes>
          {/* Chuyển hướng các đường dẫn cũ (.html, /dowload, /profile/photos) */}
          {Object.entries(legacyRoutes).map(([path, to]) => (
            <Route key={path} path={path} element={<LegacyRoute to={to} />} />
          ))}

          {/* Các trang có Header, ẩn Footer */}
          <Route element={<Layout showFooter={false} />}>
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Login />} />
            <Route path="photobooth" element={<PhotoBooth />} />
            <Route path="software" element={<Software />} />
            <Route element={<ProtectedRoute />}>
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route element={<DesktopDownloadRoute />}>
              <Route path="download" element={<Download />} />
            </Route>
          </Route>

          {/* Phòng chụp & Kết quả Photo Booth (toàn màn hình, ẩn Header + Footer) */}
          <Route element={<Layout showHeader={false} showFooter={false} />}>
            <Route path="photobooth/studio" element={<PhotoBoothStudio />} />
            <Route path="photobooth/result" element={<PhotoBoothResult />} />
          </Route>

          {/* Các trang Cửa hàng & Thanh toán (đủ Header + Footer) */}
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="products" element={<Products />} />
            <Route path="product-detail" element={<ProductDetail />} />
            <Route path="rentals" element={<Navigate to="/products" replace />} />
            <Route path="about" element={<About />} />
            <Route path="success" element={<Success />} />
            <Route element={<ProtectedRoute />}>
              <Route path="checkout" element={<Checkout />} />
              <Route path="checkout/payment" element={<CheckoutPayment />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>

          {/* Khu vực Quản trị (yêu cầu đăng nhập + vai trò admin) */}
          <Route element={<ProtectedRoute admin />}>
            <Route path="admin" element={<Admin />} />
            <Route path="admin/photobooth/frames" element={<AdminPhotoBoothRoute tab="frames" />} />
            <Route
              path="admin/photobooth/frames/create"
              element={<AdminPhotoBoothRoute tab="frames" mode="create" />}
            />
            <Route
              path="admin/photobooth/frames/:id/edit"
              element={<AdminPhotoBoothRoute tab="frames" mode="edit" />}
            />
            <Route
              path="admin/photobooth/categories"
              element={<AdminPhotoBoothRoute tab="categories" />}
            />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
