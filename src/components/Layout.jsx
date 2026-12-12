import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../state/AuthContext';
import { useShop } from '../state/ShopContext';
import { currency, itemKey } from '../utils/shop';
import { productImageSrc, productImageSrcSet } from '../utils/assets';
import { Icon, Loader, Overlay } from './UI';
import CatalogUpdateToast from './CatalogUpdateToast';

const storefrontLogo = '/Images/vyart-silver.png';

export default function Layout({ showHeader = true, showFooter = true }) {
  const { user, role, logout } = useAuth();
  const { cart, count, total, dispatch, drawer, setDrawer, toast } = useShop();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    setDrawer(null);
  }, [location.pathname, location.search, setDrawer]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);
  async function signout() {
    try {
      await logout();
      toast('Đã đăng xuất!', 'success');
      setDrawer(null);
      navigate('/');
    } catch {
      toast('Lỗi đăng xuất. Vui lòng thử lại.', 'error');
    }
  }
  const links = (
    <>
      <NavLink to="/" end>
        Home
      </NavLink>
      <NavLink
        to="/products"
        className={({ isActive }) =>
          isActive || location.pathname === '/product-detail' ? 'active' : ''
        }
      >
        Products
      </NavLink>
      <NavLink to="/photobooth">Photo Booth</NavLink>
      <NavLink to="/software">Phần mềm</NavLink>
      <NavLink
        to="/download"
        className={({ isActive }) =>
          ['mfc-desktop-only', isActive ? 'active' : ''].filter(Boolean).join(' ')
        }
        onClick={() => setDrawer(null)}
      >
        Tải phần mềm
      </NavLink>
      <NavLink to="/about">About Us</NavLink>
      <Link to="/#contact" onClick={() => setDrawer(null)}>
        Contact
      </Link>
      {user && ['admin', 'staff'].includes(role) && (
        <NavLink to="/admin" className="admin-nav-link" onClick={() => setDrawer(null)}>
          <Icon name="user-shield" /> Quản trị
        </NavLink>
      )}
    </>
  );
  const account = user ? (
    <>
      <Link className="user-greeting" to="/profile">
        <Icon name="user" /> Xin chào, {user.email?.split('@')[0] || 'Bạn'}
      </Link>
      <button
        className="logout-btn icon-btn"
        title="Đăng xuất"
        aria-label="Đăng xuất"
        onClick={signout}
      >
        <Icon name="right-from-bracket" />
      </button>
    </>
  ) : (
    <Link to="/login" className="login-link">
      Đăng nhập
    </Link>
  );
  const isTransparentHeader =
    location.pathname === '/' ||
    location.pathname === '/about' ||
    location.pathname === '/software' ||
    location.pathname === '/download';
  const headerClass = [
    'mfc-laravel-header',
    isTransparentHeader ? 'mfc-header-transparent' : '',
    scrolled ? 'is-scrolled' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      {showHeader && (
        <div id="site-header" className={headerClass}>
          <div className="container">
            <header>
              <Link className="logo" to="/" aria-label="VYART - Trang chủ">
                <img width="150" height="50" src={storefrontLogo} alt="VYART" />
              </Link>
              <div className="desktop-header-group">
                <nav id="desktop-nav">{links}</nav>
                <div className="header-actions desktop-actions">
                  <button
                    className="icon-btn header-cart-btn"
                    title="Giỏ hàng"
                    aria-label={`Giỏ hàng (${count} sản phẩm)`}
                    onClick={() => setDrawer('cart')}
                  >
                    <Icon name="cart-shopping" />
                    {count > 0 && <span className="badge-count">{count}</span>}
                  </button>
                  {account}
                </div>
              </div>
              <button
                className="mobile-menu-btn icon-btn"
                type="button"
                aria-label="Mở menu"
                aria-expanded={drawer === 'menu'}
                onClick={() => setDrawer('menu')}
              >
                <Icon name="bars" />
              </button>
            </header>
          </div>
        </div>
      )}
      <main id="page-root">
        <Suspense fallback={<Loader />}>
          <Outlet />
        </Suspense>
      </main>
      {showFooter && (
        <div id="site-footer">
          <footer className="site-footer" id="support">
            <div className="container">
              <div className="footer-grid">
                <div className="footer-brand">
                  <Link className="logo" to="/">
                    <img
                      width="240"
                      height="80"
                      src={storefrontLogo}
                      alt="VYART"
                      loading="lazy"
                      decoding="async"
                    />
                  </Link>
                  <p>
                    Unleash the Raze within. Transform every frame into a masterpiece of chaos and
                    color.
                  </p>
                </div>
                <div className="footer-links">
                  <h3>EXPLORE</h3>
                  <ul>
                    <li>
                      <Link to="/">Home</Link>
                    </li>
                    <li>
                      <Link to="/products">Products</Link>
                    </li>
                    <li>
                      <Link to="/photobooth">Photo Booth</Link>
                    </li>
                  </ul>
                </div>
                <div className="footer-links">
                  <h3>SUPPORT</h3>
                  <ul>
                    <li>
                      <Link to="/#contact">FAQ</Link>
                    </li>
                    <li>
                      <Link to="/#contact">Warranty</Link>
                    </li>
                  </ul>
                </div>
              </div>
              <div className="footer-bottom">
                <p>© 2026 MYFCam. All rights reserved.</p>
              </div>
            </div>
          </footer>
        </div>
      )}
      {drawer === 'menu' && (
        <Overlay drawer title="MENU" className="mobile-drawer-panel" close={() => setDrawer(null)}>
          <div className="mobile-menu-links">
            {links}
            <div className="mobile-menu-divider" />
            <button className="mobile-menu-linkish" onClick={() => setDrawer('cart')}>
              <Icon name="cart-shopping" /> Giỏ hàng ({count})
            </button>
            <div className="mobile-menu-divider" />
            {account}
          </div>
        </Overlay>
      )}
      {drawer === 'cart' && (
        <Overlay
          drawer
          title="GIỎ HÀNG CỦA BẠN"
          className="cart-drawer-panel"
          close={() => setDrawer(null)}
          footer={
            cart.length > 0 && (
              <>
                <div className="cart-total-row">
                  <span>Tổng cộng:</span>
                  <strong>{currency(total)}</strong>
                </div>
                <Link
                  className="btn btn-gold full-width"
                  onClick={() => setDrawer(null)}
                  to="/checkout"
                >
                  TIẾN HÀNH THANH TOÁN
                </Link>
              </>
            )
          }
        >
          {!cart.length ? (
            <div className="cart-empty-box">
              <Icon name="cart-shopping" />
              <p>Giỏ hàng đang trống</p>
              <Link className="btn btn-gold" onClick={() => setDrawer(null)} to="/products">
                Tiếp tục mua sắm
              </Link>
            </div>
          ) : (
            cart.map((item) => (
              <div className="cart-item" key={itemKey(item)}>
                <div className="cart-item-thumb">
                  <img
                    src={productImageSrc(item.img)}
                    srcSet={productImageSrcSet(item.img)}
                    alt={item.title}
                    decoding="async"
                  />
                </div>
                <div className="cart-item-info">
                  <div className="cart-item-heading">
                    <div className="cart-item-title">{item.title}</div>
                    <button
                      className="cart-remove-btn"
                      aria-label={`Xóa ${item.title}`}
                      onClick={() => {
                        if (window.confirm('Xóa khỏi giỏ hàng?'))
                          dispatch({ type: 'remove', key: itemKey(item) });
                      }}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                  <div className="cart-item-row">
                    <div className="qty-box">
                      <button
                        aria-label={`Giảm số lượng ${item.title}`}
                        disabled={item.qty <= 1}
                        onClick={() =>
                          dispatch({ type: 'quantity', key: itemKey(item), delta: -1 })
                        }
                      >
                        −
                      </button>
                      <span>{item.qty}</span>
                      <button
                        aria-label={`Tăng số lượng ${item.title}`}
                        onClick={() => dispatch({ type: 'quantity', key: itemKey(item), delta: 1 })}
                      >
                        +
                      </button>
                    </div>
                    <strong className="text-gold">{currency(item.currentPrice * item.qty)}</strong>
                  </div>
                </div>
              </div>
            ))
          )}
        </Overlay>
      )}
      <CatalogUpdateToast />
    </>
  );
}
