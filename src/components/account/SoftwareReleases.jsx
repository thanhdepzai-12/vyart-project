import { useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { useShop } from '../../state/ShopContext';

export default function SoftwareReleases({ releases }) {
  const { toast } = useShop();
  const [busy, setBusy] = useState(false);

  async function download(releaseId) {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await apiRequest(`/downloads/software/${releaseId}`);
      window.location.assign(data.url);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!releases.length) return null;

  return (
    <section className="mfc-sw-panel-block">
      <div className="mfc-sw-panel-head">
        <h3>Bản phát hành</h3>
        <span>{releases.length} phiên bản</span>
      </div>
      <div className="mfc-sw-rows">
        {releases.map((release) => (
          <div key={release.id} className="mfc-sw-row-card">
            <div className="mfc-sw-row-info">
              <strong>
                {release.product && `${release.product} · `}v{release.version} ·{' '}
                {release.platform === 'windows' ? 'Windows' : release.platform}
              </strong>
              {release.notes && <p>{release.notes}</p>}
            </div>
            <button
              type="button"
              className="btn btn-gold mfc-sw-row-btn mfc-desktop-only"
              disabled={busy}
              onClick={() => void download(release.id)}
            >
              Tải ứng dụng
            </button>
            <span className="muted-text mfc-mobile-only">
              Chỉ hỗ trợ tải bộ cài trên máy tính
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
