import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ErrorMessage, Loader } from '../components/UI';
import useApiResource from '../hooks/useApiResource';
import { buildQuery } from '../services/apiClient';
import { framesPath } from '../services/photoboothService';
import { frameLayouts, frameThemes, studioFramesQuery } from './themeFrames';

export default function ThemeFramePicker() {
  const [category, setCategory] = useState('');
  const [layout, setLayout] = useState('4-cut');
  const selection = { category, layout };
  const frames = useApiResource(
    category ? framesPath(studioFramesQuery(new URLSearchParams(selection))) : null,
    { keepPreviousData: true },
  );

  return (
    <section className="container pb-theme-picker" aria-labelledby="pb-theme-title">
      <h2 id="pb-theme-title">Khung theo chủ đề</h2>
      <div className="pb-seg-buttons" role="group" aria-label="Chủ đề khung">
        {Object.entries(frameThemes).map(([slug, title]) => (
          <button
            className={`pb-seg-btn${category === slug ? ' active' : ''}`}
            type="button"
            key={slug}
            aria-pressed={category === slug}
            onClick={() => setCategory(slug)}
          >
            {title}
          </button>
        ))}
      </div>
      {category && (
        <>
          <div className="pb-seg-buttons" role="group" aria-label="Bố cục khung">
            {Object.entries(frameLayouts).map(([slug, title]) => (
              <button
                className={`pb-seg-btn${layout === slug ? ' active' : ''}`}
                type="button"
                key={slug}
                aria-pressed={layout === slug}
                onClick={() => setLayout(slug)}
              >
                {title}
              </button>
            ))}
          </div>
          {frames.loading ? (
            <Loader text="Đang tải khung ảnh…" />
          ) : frames.error ? (
            <>
              <ErrorMessage error={frames.error} />
              <button type="button" className="btn btn-outline" onClick={frames.reload}>
                Thử lại
              </button>
            </>
          ) : !frames.data?.length ? (
            <Empty>Chưa có khung ảnh trong bố cục này.</Empty>
          ) : (
            <div
              className={`pb-theme-frames${frames.refreshing ? ' mfc-refreshing' : ''}`}
              aria-busy={frames.refreshing || undefined}
            >
              {frames.data.map((frame) => (
                <Link
                  className="pb-pure-frame-pick"
                  key={frame.id}
                  to={`/photobooth/studio${buildQuery({ frame: frame.slug, ...selection })}`}
                >
                  <div className="pb-pure-frame-visual">
                    <img
                      src={frame.thumbnail_url || frame.frame_url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <span className="pb-pure-frame-label">
                    <strong>{frame.name}</strong>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
