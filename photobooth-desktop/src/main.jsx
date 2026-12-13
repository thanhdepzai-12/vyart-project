import { createRoot } from 'react-dom/client';
import './styles/booth.css';
import './styles/kiosk.css';
import '../../../src/photobooth/photoTray.css';

const root = createRoot(document.getElementById('root'));
if (import.meta.env.MODE === 'booth-preview') {
  const [{ default: PreviewApp }, { installPreviewBridge }] = await Promise.all([
    import('./preview/PreviewApp'),
    import('./preview/client'),
    import('./styles/admin.css'),
  ]);
  installPreviewBridge();
  root.render(<PreviewApp />);
} else {
  const { default: DesktopKiosk } = await import('./preview/DesktopKiosk');
  root.render(<DesktopKiosk />);
}
