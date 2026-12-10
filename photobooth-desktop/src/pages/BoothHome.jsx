import { useMemo } from 'react';
import SvgIcon from '../components/SvgIcon';
import { DEFAULT_CAPTURE_COUNT, getRequiredPhotoCount } from '../utils/composer';

function pickFeaturedThree(frames) {
  const visible = frames.filter((f) => f.visible !== false);
  if (visible.length <= 3) return visible;

  // Prefer 3 distinct visual layouts (e.g. featured first, varying photo_count/aspect)
  const picked = [];
  const usedKeys = new Set();

  const sorted = [...visible].sort((a, b) => {
    const featDiff = (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0);
    if (featDiff !== 0) return featDiff;
    return Number(a.sort_order || 0) - Number(b.sort_order || 0);
  });

  // First try to pick 3 with diverse aspect ratios or photo counts
  const seenSignatures = new Set();
  for (const frame of sorted) {
    const ratio = Math.round(((frame.canvas_width || 1200) / Math.max(1, frame.canvas_height || 3600)) * 10);
    const sig = `${getRequiredPhotoCount(frame)}-${ratio}`;
    if (!seenSignatures.has(sig)) {
      picked.push(frame);
      usedKeys.add(frame.frameKey);
      seenSignatures.add(sig);
      if (picked.length === 3) break;
    }
  }

  for (const frame of sorted) {
    if (picked.length === 3) break;
    if (!usedKeys.has(frame.frameKey)) {
      picked.push(frame);
      usedKeys.add(frame.frameKey);
    }
  }
  return picked;
}

export default function BoothHome({
  frames,
  config,
  isFullscreen,
  onToggleFullscreen,
  onStartWithFrame,
  syncing,
}) {
  const branding = config?.branding || {};
  const heroFrames = useMemo(() => pickFeaturedThree(frames), [frames]);
  const defaultFrame =
    heroFrames.find((frame) => getRequiredPhotoCount(frame) === DEFAULT_CAPTURE_COUNT) ||
    frames.find((frame) => frame.visible !== false && getRequiredPhotoCount(frame) === DEFAULT_CAPTURE_COUNT) ||
    null;

  return (
    <div className="pb-stage pb-home-stage">
      <div className="pb-aura-layer" aria-hidden="true" />

      <div className="pb-top-corner-tools">
        {syncing && <span className="pb-sync-pill">Đang đồng bộ khung...</span>}
        <button
          type="button"
          className="pb-icon-pill"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình Kiosk'}
          aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình Kiosk'}
        >
          <SvgIcon name={isFullscreen ? 'compress' : 'expand'} size={18} />
        </button>
      </div>

      <main className="pb-home-center">
        <div className="pb-home-brand-block">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={branding.shopName || 'MYFCam'}
              className="pb-home-custom-logo"
            />
          ) : (
            <div className="pb-home-kicker">{branding.shopName || 'MYFCam Photo Booth'}</div>
          )}

          <h1 className="pb-home-wordmark">{branding.wordmark || 'photobooth'}</h1>
          {branding.subtitle && <p className="pb-home-subtitle">{branding.subtitle}</p>}
        </div>

        {/* 3 centered clickable frames */}
        <section className="pb-hero-frames" aria-label="Chọn nhanh bố cục khung">
          {heroFrames.length === 0 ? (
            <div className="pb-empty-home-card">
              <SvgIcon name="image" size={28} />
              <p>Chưa có khung ảnh nào được hiển thị.</p>
              <small>Nhấn Ctrl + Shift + A để vào Quản trị đồng bộ khung Web hoặc tải khung riêng.</small>
            </div>
          ) : (
            heroFrames.map((frame, idx) => {
              const count = getRequiredPhotoCount(frame);
              return (
                <button
                  key={frame.frameKey}
                  type="button"
                  className={`pb-hero-frame-card pb-hero-pos-${idx}`}
                  onClick={() => onStartWithFrame(frame)}
                >
                  <div className="pb-hero-frame-paper">
                    <img
                      src={frame.thumbnail_url || frame.frame_url}
                      alt={frame.name}
                      draggable={false}
                    />
                  </div>
                  <div className="pb-hero-frame-caption">
                    <strong>{frame.name}</strong>
                    <span>{count} ảnh chụp</span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        <div className="pb-home-cta-wrap">
          <button
            type="button"
            className="pb-start-cta"
            onClick={() => onStartWithFrame(defaultFrame)}
          >
            <span>START</span>
            <SvgIcon name="arrow-right" size={20} />
          </button>
        </div>
      </main>
    </div>
  );
}
