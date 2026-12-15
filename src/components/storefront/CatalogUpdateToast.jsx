import { useEffect, useState } from 'react';
import { Icon } from '../common/UI';
import {
  applyCatalogRefresh,
  dismissCatalogUpdate,
  getCatalogFreshnessState,
  subscribeCatalogFreshness,
} from '../../services/catalogFreshness';

export default function CatalogUpdateToast() {
  const [freshness, setFreshness] = useState(() => getCatalogFreshnessState());

  useEffect(() => subscribeCatalogFreshness(setFreshness), []);

  useEffect(() => {
    if (!freshness.visible) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !freshness.refreshing) {
        dismissCatalogUpdate();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [freshness.visible, freshness.refreshing]);

  if (!freshness.visible) return null;

  return (
    <aside
      className="mfc-catalog-update-toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label="Thông báo cập nhật dữ liệu sản phẩm"
    >
      <div className="mfc-catalog-update-body">
        <span className="mfc-catalog-update-dot" aria-hidden="true" />
        <div className="mfc-catalog-update-copy">
          <p className="mfc-catalog-update-text">Có dữ liệu sản phẩm mới</p>
          {freshness.error && (
            <p className="mfc-catalog-update-error" role="alert">
              {freshness.error}
            </p>
          )}
        </div>
      </div>

      <div className="mfc-catalog-update-actions">
        <button
          type="button"
          className="mfc-catalog-update-refresh"
          disabled={freshness.refreshing}
          aria-busy={freshness.refreshing}
          onClick={() => void applyCatalogRefresh()}
        >
          <Icon
            name="arrows-rotate"
            className={freshness.refreshing ? 'mfc-catalog-update-spin' : ''}
          />
          <span>{freshness.refreshing ? 'Đang làm mới' : 'Làm mới'}</span>
        </button>

        <button
          type="button"
          className="mfc-catalog-update-close"
          aria-label="Đóng thông báo"
          disabled={freshness.refreshing}
          onClick={() => dismissCatalogUpdate()}
        >
          <Icon name="xmark" />
        </button>
      </div>
    </aside>
  );
}
