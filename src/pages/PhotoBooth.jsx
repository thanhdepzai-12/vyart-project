import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, Loader } from '../components/UI';
import { photoboothService } from '../services/photoboothService';
import { readPublicResource } from '../services/apiClient';
import { getRequiredPhotoCount } from '../photobooth/composer';
import '../styles/photobooth.css';

export default function PhotoBooth() {
  const navigate = useNavigate();
  const [frames, setFrames] = useState(
    () => readPublicResource('/photobooth/frames?per_page=3')?.data || [],
  );
  const [loading, setLoading] = useState(() => frames.length === 0);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setError(null);
      try {
        const frameRes = await photoboothService.getFrames({ per_page: 3 });
        if (!active) return;
        setFrames(Array.isArray(frameRes?.items) ? frameRes.items : []);
      } catch (err) {
        if (!active) return;
        setError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  // Show 3 centered white clickable frame options right in the middle of the screen
  const threeShowcaseFrames = useMemo(() => frames.slice(0, 3), [frames]);
  const defaultFrame = threeShowcaseFrames[0] || frames[0] || null;

  function handleStartCapture() {
    const slug = defaultFrame?.slug || '';
    navigate(slug ? `/photobooth/studio?frame=${encodeURIComponent(slug)}` : '/photobooth/studio');
  }

  return (
    <div className="pb-page pb-aura-surface pb-page-clean">
      <section className="pb-aura-hero">
        <div className="container pb-aura-stage">
          <div className="pb-aura-center-copy">
            <h1 className="pb-wordmark" aria-label="MYFCam Photo Booth Studio">
              photobooth
            </h1>
            <p className="pb-aura-subtitle">
              Chọn 1 trong 3 khung ảnh bên dưới hoặc nhấn START để bắt đầu chụp ngay trên trình
              duyệt.
            </p>
            <div className="pb-start-wrap">
              <button
                type="button"
                className="pb-start-pill-btn"
                onClick={handleStartCapture}
                disabled={loading && frames.length === 0}
              >
                <span>START</span>
                <Icon name="circle-play" />
              </button>
            </div>
          </div>

          {loading ? (
            <Loader text="Đang tải khung ảnh Photo Booth..." />
          ) : error ? (
            <div className="empty-state" role="alert">
              <p>{error.message || 'Không thể tải danh sách khung ảnh từ máy chủ.'}</p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => window.location.reload()}
              >
                Tải lại
              </button>
            </div>
          ) : (
            <div className="pb-three-frames" aria-label="Chọn 3 khung ảnh Photo Booth">
              {threeShowcaseFrames.map((frame) => {
                const photoCount = getRequiredPhotoCount(frame);
                return (
                  <Link
                    key={frame.id || frame.slug}
                    to={`/photobooth/studio?frame=${encodeURIComponent(frame.slug)}`}
                    className="pb-pure-frame-pick"
                    aria-label={`Chọn khung ${frame.name} (${photoCount} ô ảnh)`}
                  >
                    <div className="pb-pure-frame-visual">
                      <img
                        src={frame.thumbnail_url || frame.frame_url}
                        alt={frame.name}
                        loading="eager"
                        decoding="async"
                      />
                    </div>
                    <span className="pb-pure-frame-label">
                      <strong>{frame.name}</strong>
                      <small>{photoCount} ô ảnh</small>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
