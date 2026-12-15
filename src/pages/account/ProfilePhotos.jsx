import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog, Empty, Icon, Loader, Overlay } from '../../components/common/UI';
import { useShop } from '../../state/ShopContext';
import { photoboothService } from '../../services/photoboothService';
import { formatDate } from '../../utils/shop';
import '../../styles/photobooth.css';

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
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const downloading = useRef(false);
  const [downloadingId, setDownloadingId] = useState(null);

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

  async function handleDownload(photo, format) {
    if (downloading.current) return;
    downloading.current = true;
    setDownloadingId(photo.id);
    try {
      const res = await photoboothService.getProfilePhotoDownloadUrl(photo.id, format);
      if (!res?.download_url) throw new Error('Không tìm thấy liên kết tải ảnh.');
      const response = await fetch(res.download_url, { cache: 'no-store' });
      if (!response.ok) throw new Error('Không thể chuẩn bị ảnh. Vui lòng thử lại.');
      const blob = await response.blob();
      if (blob.type !== 'image/' + format) throw new Error('Máy chủ trả về ảnh sai định dạng.');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `myfcam-photo-${photo.id}.${format === 'jpeg' ? 'jpg' : 'png'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast(err.message || 'Không thể tạo liên kết tải ảnh.', 'error');
    } finally {
      setDownloadingId(null);
      downloading.current = false;
    }
  }

  function handleDelete(photo) {
    setConfirmDeletePhoto(photo);
  }

  async function performDelete(photo) {
    setDeletingId(photo.id);
    try {
      await photoboothService.deleteProfilePhoto(photo.id);
      setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
      if (previewPhoto?.id === photo.id) setPreviewPhoto(null);
      toast('Đã xóa ảnh khỏi thư viện của bạn.', 'success');
      return true;
    } catch (err) {
      toast(err.message || 'Không thể xóa ảnh.', 'error');
      return false;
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
        <Loader text="Đang tải thư viện ảnh…" />
      ) : !hasLoaded ? null : photos.length === 0 ? (
        <Empty>
          <div className="pb-gallery-empty">
            <Icon name="camera-retro" />
            <h2>Thư viện Photo Booth đang trống</h2>
            <p>
              Sau khi chụp và ghép khung, bấm &ldquo;Lưu vào tài khoản&rdquo; để thêm ảnh vào thư viện.
            </p>
            <Link to="/photobooth" className="btn btn-gold">
              Mở Photo Booth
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
                    src={photo.thumbnail_url || photo.preview_url}
                    alt={photo.frame_name || `Ảnh Photo Booth #${photo.id}`}
                    loading="lazy"
                  />
                </button>
                <div className="pb-saved-info">
                  <strong>{photo.frame_name || `Ảnh Photo Booth #${photo.id}`}</strong>
                  <span className="muted-text">
                    {formatDate(photo.created_at)} · {photo.width}×{photo.height}
                  </span>
                  <div className="pb-saved-actions">
                    <button
                      type="button"
                      className="btn btn-gold pb-small-btn"
                      disabled={downloadingId !== null}
                      onClick={() => handleDownload(photo, 'png')}
                    >
                      <Icon name="download" /> {downloadingId === photo.id ? 'Đang chuẩn bị ảnh…' : 'Tải PNG'}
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
                disabled={downloadingId !== null}
                onClick={() => handleDownload(previewPhoto, 'png')}
              >
                <Icon name="download" /> {downloadingId === previewPhoto.id ? 'Đang chuẩn bị ảnh…' : 'Tải PNG'}
              </button>
              <button type="button" className="btn btn-outline" disabled={downloadingId !== null}
                onClick={() => handleDownload(previewPhoto, 'jpeg')}>Tải JPEG</button>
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
      {confirmDeletePhoto && (
        <ConfirmDialog
          title="Xóa ảnh vĩnh viễn"
          question="Xóa ảnh này khỏi thư viện cá nhân?"
          note="Ảnh sẽ bị xóa vĩnh viễn khỏi kho lưu trữ riêng tư của bạn và không thể khôi phục."
          icon="trash-can"
          confirmLabel="Xác nhận xóa"
          pendingLabel="Đang xóa…"
          danger
          action={() => performDelete(confirmDeletePhoto)}
          close={() => setConfirmDeletePhoto(null)}
        />
      )}
    </div>
  );
}
