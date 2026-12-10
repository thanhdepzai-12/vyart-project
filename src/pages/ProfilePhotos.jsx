import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Icon, Loader, Overlay } from '../components/UI';
import { useShop } from '../state/ShopContext';
import { photoboothService } from '../services/photoboothService';
import { formatDate } from '../utils/shop';
import '../styles/photobooth.css';

export default function ProfilePhotos() {
  const { toast } = useShop();

  const [photos, setPhotos] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    photoboothService
      .getProfilePhotos({ page, per_page: 12 }, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setPhotos(Array.isArray(res?.items) ? res.items : []);
        setMeta(res?.meta || null);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.name !== 'AbortError') setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, revision]);

  async function handleDownload(photo) {
    try {
      const res = await photoboothService.getProfilePhotoDownloadUrl(photo.id);
      const url = res?.download_url || photo.preview_url;
      if (!url) {
        toast('Không tìm thấy liên kết tải ảnh.', 'error');
        return;
      }
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.download = `myfcam-photo-${photo.id}.${photo.mime_type === 'image/jpeg' ? 'jpg' : 'png'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast(err.message || 'Không thể tạo liên kết tải ảnh.', 'error');
    }
  }

  async function handleDelete(photo) {
    if (!window.confirm('Bạn có chắc muốn xóa vĩnh viễn ảnh này khỏi thư viện cá nhân?')) {
      return;
    }
    setDeletingId(photo.id);
    try {
      await photoboothService.deleteProfilePhoto(photo.id);
      setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
      if (previewPhoto?.id === photo.id) setPreviewPhoto(null);
      toast('Đã xóa ảnh khỏi thư viện của bạn.', 'success');
    } catch (err) {
      toast(err.message || 'Không thể xóa ảnh.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      <div className="pb-gallery-head-actions">
        <Link to="/photobooth/studio" className="btn btn-gold">
          <Icon name="camera" /> Chụp ảnh mới
        </Link>
      </div>

      <p className="pb-privacy-banner">
        <Icon name="shield-halved" /> Mọi ảnh bạn lưu đều nằm trong vùng lưu trữ riêng tư. Đường dẫn
        xem và tải ảnh có thời hạn ngắn để bảo vệ quyền riêng tư, và bạn có thể xóa ảnh bất cứ lúc
        nào.
      </p>

      {error && (
        <div className="empty-state" role="alert">
          <p>{error.message || 'Không thể tải thư viện ảnh.'}</p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setRevision((value) => value + 1)}
          >
            Thử lại
          </button>
        </div>
      )}
      {loading && !hasLoaded ? (
        <Loader text="Đang tải thư viện ảnh của bạn..." />
      ) : !hasLoaded ? null : photos.length === 0 ? (
        <Empty>
          <div className="pb-gallery-empty">
            <Icon name="camera-retro" />
            <h2>Bạn chưa lưu bức ảnh Photo Booth nào</h2>
            <p>
              Hãy thử chụp ảnh với các khung thiết kế mới nhất và bấm &ldquo;Lưu vào tài
              khoản&rdquo;.
            </p>
            <Link to="/photobooth" className="btn btn-gold">
              Trải nghiệm Photo Booth ngay
            </Link>
          </div>
        </Empty>
      ) : (
        <div className={loading ? 'mfc-refreshing' : undefined} aria-busy={loading || undefined}>
          <div className="pb-saved-grid">
            {photos.map((photo) => (
              <article className="pb-saved-card" key={photo.id}>
                <button
                  type="button"
                  className="pb-saved-thumb-btn"
                  onClick={() => setPreviewPhoto(photo)}
                  aria-label={`Xem ảnh ${photo.frame_name || photo.id}`}
                >
                  <img
                    src={photo.preview_url}
                    alt={photo.frame_name || `Ảnh Photo Booth #${photo.id}`}
                    loading="lazy"
                  />
                </button>
                <div className="pb-saved-info">
                  <strong>{photo.frame_name || `MYFCam Strip #${photo.id}`}</strong>
                  <span className="muted-text">
                    {formatDate(photo.created_at)} · {photo.width}×{photo.height}
                  </span>
                  <div className="pb-saved-actions">
                    <button
                      type="button"
                      className="btn btn-gold pb-small-btn"
                      onClick={() => handleDownload(photo)}
                    >
                      <Icon name="download" /> Tải về
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger pb-small-btn"
                      disabled={deletingId === photo.id}
                      onClick={() => handleDelete(photo)}
                    >
                      <Icon name="trash" /> {deletingId === photo.id ? '...' : 'Xóa'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {meta && meta.last_page > 1 && (
            <div className="pb-pagination">
              <button
                type="button"
                className="btn btn-outline pb-small-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </button>
              <span className="muted-text">
                Trang {meta.current_page} / {meta.last_page}
              </span>
              <button
                type="button"
                className="btn btn-outline pb-small-btn"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
        </div>
      )}

      {previewPhoto && (
        <Overlay
          title={previewPhoto.frame_name || `Ảnh Photo Booth #${previewPhoto.id}`}
          close={() => setPreviewPhoto(null)}
          footer={
            <div className="pb-modal-footer">
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => handleDownload(previewPhoto)}
              >
                <Icon name="download" /> Tải ảnh gốc
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deletingId === previewPhoto.id}
                onClick={() => handleDelete(previewPhoto)}
              >
                <Icon name="trash" /> Xóa ảnh
              </button>
            </div>
          }
        >
          <div className="pb-lightbox-body">
            <img
              src={previewPhoto.preview_url}
              alt={previewPhoto.frame_name || 'Ảnh Photo Booth'}
            />
          </div>
        </Overlay>
      )}
    </div>
  );
}
