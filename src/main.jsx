import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles/storefront.css';
import './styles/storefront-components.css';
import './styles/commerce.css';
import App from './App';
import { AuthProvider } from './state/AuthContext';
import { ShopProvider } from './state/ShopContext';
import { preloadRoute } from './routes/routeModules';
import { authService } from './services/authService';

const firstRoute = preloadRoute(window.location);
const initialProfile = authService.profile();
void initialProfile.catch(() => {});
class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error, info) {
    console.error('MYFCam:', error, info);
  }
  render() {
    return this.state.failed ? (
      <div className="empty-state">
        <h1>Không thể mở VYART</h1>
        <p>Hãy kiểm tra kết nối rồi tải lại trang.</p>
        <button className="btn btn-gold" onClick={() => window.location.reload()}>
          Tải lại
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}

function mountApp() {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <AuthProvider initialProfile={initialProfile}>
            <ShopProvider>
              <App />
            </ShopProvider>
          </AuthProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </StrictMode>,
  );
}

const mountDeadline = new Promise((resolve) => setTimeout(resolve, 60));
void Promise.race([firstRoute, mountDeadline]).then(mountApp);
