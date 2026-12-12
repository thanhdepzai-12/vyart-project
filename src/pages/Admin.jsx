import { Suspense, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../state/AuthContext';
import { useShop } from '../state/ShopContext';
import { Icon, Loader, Overlay } from '../components/UI';
import AdminSignOut from '../admin/AdminSignOut';
import { NAV_GROUPS, SECTIONS } from '../admin/model';
import AdminAnalyticsPanel from '../admin/system/AdminAnalyticsPanel';
import useApiResource from '../hooks/useApiResource';
import { deferredPage } from '../routeModules';
import '../styles/admin.css';
import '../styles/photobooth.css';

const catalog = deferredPage(() => import('../admin/commerce/LaravelCatalogPanel'));
const operations = deferredPage(() => import('../admin/commerce/LaravelOperationsPanel'));
const sectionModules = {
  products: catalog,
  accessories: catalog,
  orders: operations,
  rentals: operations,
  catalog: deferredPage(() => import('../admin/system/CatalogMetaPanel')),
  software: deferredPage(() => import('../admin/commerce/LaravelSoftwarePanel')),
  users: deferredPage(() => import('../admin/UsersPanel')),
  staff: deferredPage(() => import('../admin/system/StaffPermissionsPanel')),
  photobooth: deferredPage(() => import('../admin/photobooth/PhotoBoothPanel')),
  reports: deferredPage(() => import('../admin/system/BackendReportsPanel')),
  audit: deferredPage(() => import('../admin/system/AuditLogsPanel')),
  settings: deferredPage(() => import('../admin/system/SystemSettingsPanel')),
  sepay: deferredPage(() => import('../components/SepaySettings')),
};
const LaravelCatalogPanel = catalog.Page;
const LaravelOperationsPanel = operations.Page;
const CatalogMetaPanel = sectionModules.catalog.Page;
const LaravelSoftwarePanel = sectionModules.software.Page;
const UsersPanel = sectionModules.users.Page;
const StaffPermissionsPanel = sectionModules.staff.Page;
const PhotoBoothPanel = sectionModules.photobooth.Page;
const BackendReportsPanel = sectionModules.reports.Page;
const AuditLogsPanel = sectionModules.audit.Page;
const SystemSettingsPanel = sectionModules.settings.Page;
const SepaySettings = sectionModules.sepay.Page;

export function preloadAdminSection(section) {
  if (Object.hasOwn(sectionModules, section)) return sectionModules[section].load().catch(() => {});
}

const sectionAccess = {
  overview: ['dashboard.view'],
  products: ['catalog.manage', 'inventory.manage'],
  accessories: ['catalog.manage', 'inventory.manage'],
  catalog: ['catalog.manage'],
  orders: ['sales.manage', 'payments.verify'],
  rentals: ['rentals.manage', 'payments.verify'],
  software: ['software.manage', 'payments.verify'],
  users: ['customers.view'],
  photobooth: ['photobooth.manage'],
  reports: ['reports.view', 'reports.export'],
  audit: ['audit_logs.view'],
};

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const { pathname, hash, state } = useLocation();
  const requested = params.get('view');
  const [menu, setMenu] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { user, role } = useAuth();
  const visible = Object.keys(SECTIONS).filter(
    (key) =>
      role === 'admin' ||
      sectionAccess[key]?.some((permission) => user.permissions?.includes(permission)),
  );
  const allowed = visible.includes(requested);
  const section = allowed ? requested : visible[0] || 'overview';
  const { toast } = useShop();
  const apiOrders = useApiResource(
    section === 'users' && visible.includes('orders') ? '/admin/orders' : null,
  );
  const orders = { ...apiOrders, items: apiOrders.data ?? [] };

  if (requested === 'analytics' || requested === 'overview') {
    const canonicalParams = new URLSearchParams(params);
    canonicalParams.delete('view');
    return (
      <Navigate replace to={{ pathname, search: canonicalParams.toString(), hash }} state={state} />
    );
  }

  function changeSection(key) {
    setParams(key === 'overview' ? {} : { view: key });
    setMenu(false);
  }
  async function exportUsers(rows, scope) {
    if (exporting) return;
    setExporting(true);
    try {
      const { downloadAdminReport } = await import('../services/adminReports');
      await downloadAdminReport(
        { users: rows },
        {
          selected: ['users'],
          scope: `${rows.length} bản ghi đã lọc. ${scope}`,
          reporter: user.email,
        },
      );
      toast('Đã tạo báo cáo Excel.', 'success');
    } catch (error) {
      toast(`Không thể xuất báo cáo: ${error.message}`, 'error');
    } finally {
      setExporting(false);
    }
  }
  const nav = (
    <>
      <nav aria-label="Điều hướng quản trị" className="dash-nav">
        {NAV_GROUPS.map((group) => {
          const entries = Object.entries(SECTIONS).filter(
            ([key, value]) => value.group === group.key && visible.includes(key),
          );
          if (!entries.length) return null;
          return (
            <div key={group.key} className="pba-nav-group">
              <div className="dash-nav-label">{group.label}</div>
              {entries.map(([key, value]) => (
                <button
                  key={key}
                  aria-label={value.label}
                  aria-current={section === key ? 'page' : undefined}
                  className={section === key ? 'active' : ''}
                  onPointerEnter={() => preloadAdminSection(key)}
                  onFocus={() => preloadAdminSection(key)}
                  onClick={() => changeSection(key)}
                >
                  <Icon name={value.icon} />
                  <span>{value.label}</span>
                  {key === 'overview' && <span className="dash-nav-dot" />}
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="dash-sidebar-bottom">
        <div className="dash-sidebar-status">
          <span className="dash-live-dot" />
          <span>MYFCam Admin Workspace</span>
        </div>
        <Link to="/" className="dash-sidebar-link">
          <Icon name="arrow-up-right-from-square" />
          Xem cửa hàng
        </Link>
        <AdminSignOut />
      </div>
    </>
  );
  return (
    <div className="admin-dashboard">
      <aside className="dash-sidebar">
        <Link className="dash-brand" to="/">
          <img src="/Images/optimized/logo.webp" alt="MYFCam" />
          <span>ADMIN CONSOLE</span>
        </Link>
        {nav}
      </aside>
      <div className="dash-workspace">
        <header className="dash-topbar">
          <div className="dash-topbar-left">
            <button
              className="dash-icon-button dash-mobile-toggle"
              aria-label="Mở menu"
              onClick={() => setMenu(true)}
            >
              <Icon name="bars" />
            </button>
            <span>
              WORKSPACE <Icon name="chevron-right" />
              <strong>{SECTIONS[section].label}</strong>
            </span>
          </div>
          <div className="dash-topbar-right">
            <span className="dash-admin-badge">
              <Icon name="shield-halved" />
              {role === 'staff' ? 'Nhân viên' : 'Quản trị viên'}
            </span>
            <span className="dash-topbar-divider" />
            <span className="dash-avatar">{(user.email || 'A').slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.email?.split('@')[0] || 'Admin'}</strong>
              <small>{user.email}</small>
            </div>
          </div>
        </header>
        <main className="dash-content">
          <div className="dash-page-heading">
            <div>
              <span className="dash-eyebrow">QUẢN TRỊ HỆ THỐNG</span>
              <h1>{SECTIONS[section].label}</h1>
              <p>{SECTIONS[section].description}</p>
            </div>
            <div className="dash-heading-actions">
              <span className="dash-today">
                <Icon name="calendar-days" />
                {new Intl.DateTimeFormat('vi-VN', {
                  timeZone: 'Asia/Bangkok',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                }).format(new Date())}
              </span>
              {section !== 'reports' && visible.includes('reports') && (
                <button className="dash-button secondary" onClick={() => changeSection('reports')}>
                  <Icon name="file-arrow-down" />
                  Xuất báo cáo
                </button>
              )}
            </div>
          </div>
          <Suspense fallback={<Loader />}>
            {section === 'overview' && visible.includes('overview') && <AdminAnalyticsPanel />}
            {!visible.length && (
              <p className="dash-error-note">Tài khoản chưa được cấp quyền quản trị.</p>
            )}
            {(section === 'products' || section === 'accessories') && (
              <LaravelCatalogPanel key={section} type={section} />
            )}
            {section === 'catalog' && <CatalogMetaPanel />}
            {section === 'orders' && <LaravelOperationsPanel key="sales" />}
            {section === 'rentals' && <LaravelOperationsPanel key="rentals" rentals />}
            {section === 'software' && <LaravelSoftwarePanel />}
            {section === 'users' && (
              <UsersPanel
                ordersResource={orders}
                exportUsers={exportUsers}
                exporting={exporting}
                canGrantAdmin={user.is_root_admin === true}
              />
            )}
            {section === 'staff' && <StaffPermissionsPanel />}
            {section === 'photobooth' && <PhotoBoothPanel />}
            {section === 'reports' && <BackendReportsPanel />}
            {section === 'audit' && <AuditLogsPanel />}
            {section === 'settings' && <SystemSettingsPanel />}
            {section === 'sepay' && <SepaySettings scope="platform" />}
          </Suspense>
          <footer className="dash-footer">
            <span>© 2026 MYFCam</span>
            <span>Hệ thống quản trị cửa hàng</span>
          </footer>
        </main>
      </div>
      {menu && (
        <Overlay
          drawer
          title="MYFCam · Quản trị"
          className="dash-mobile-sidebar"
          close={() => setMenu(false)}
        >
          {nav}
        </Overlay>
      )}
    </div>
  );
}
