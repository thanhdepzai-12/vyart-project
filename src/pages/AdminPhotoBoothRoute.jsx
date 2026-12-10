import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../state/AuthContext';
import { Icon, Overlay } from '../components/UI';
import AdminSignOut from '../admin/AdminSignOut';
import { SECTIONS } from '../admin/model';
import PhotoBoothPanel from '../admin/photobooth/PhotoBoothPanel';
import '../styles/admin.css';
import '../styles/photobooth.css';

export default function AdminPhotoBoothRoute({ tab = 'frames', mode = null }) {
  const { id } = useParams();
  const [menu, setMenu] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  function changeSection(key) {
    setMenu(false);
    if (key === 'photobooth') {
      navigate('/admin/photobooth/frames');
      return;
    }
    navigate(key === 'overview' ? '/admin' : `/admin?view=${key}`);
  }

  const nav = (
    <>
      <div className="dash-nav-label">QUẢN LÝ CỬA HÀNG</div>
      <nav aria-label="Điều hướng quản trị" className="dash-nav">
        {Object.entries(SECTIONS).map(([key, value]) => (
          <button
            key={key}
            aria-label={value.label}
            aria-current={key === 'photobooth' ? 'page' : undefined}
            className={key === 'photobooth' ? 'active' : ''}
            onClick={() => changeSection(key)}
          >
            <Icon name={value.icon} />
            <span>{value.label}</span>
          </button>
        ))}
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
              <strong>Photo Booth</strong>
            </span>
          </div>
          <div className="dash-topbar-right">
            <span className="dash-admin-badge">
              <Icon name="shield-halved" />
              Quản trị viên
            </span>
            <span className="dash-topbar-divider" />
            <span className="dash-avatar">{(user?.email || 'A').slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user?.email?.split('@')[0] || 'Admin'}</strong>
              <small>{user?.email}</small>
            </div>
          </div>
        </header>
        <main className="dash-content">
          <div className="dash-page-heading">
            <div>
              <span className="dash-eyebrow">QUẢN TRỊ PHOTO BOOTH</span>
              <h1>Photo Booth Studio &amp; Khung ảnh</h1>
              <p>Quản lý khung ảnh PNG, thiết kế tọa độ ô ảnh, danh mục và thống kê sử dụng.</p>
            </div>
          </div>
          <PhotoBoothPanel initialTab={tab} initialFrameMode={mode} editFrameId={id || null} />
          <footer className="dash-footer">
            <span>© 2026 MYFCam</span>
            <span>Hệ thống quản trị Photo Booth</span>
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
