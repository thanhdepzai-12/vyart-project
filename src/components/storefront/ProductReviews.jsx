import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useApiResource from '../../hooks/useApiResource';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../state/AuthContext';
import { Icon, Loader } from '../common/UI';
import Pagination from '../common/Pagination';

const scores = [1, 2, 3, 4, 5];
const editorId = 'viet-danh-gia';
const scoreFormat = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeZone: 'Asia/Bangkok',
});

function StarScore({ rating }) {
  return (
    <span className="pdp-review-stars" role="img" aria-label={`${rating} trên 5 sao`}>
      {scores.map((score) => (
        <Icon
          key={score}
          name="star"
          className={`fa-solid fa-star${score <= rating ? ' is-filled' : ''}`}
        />
      ))}
    </span>
  );
}

function ReviewSummary({ summary }) {
  const total = summary?.count ?? 0;
  return (
    <div className="pdp-review-summary">
      <div className="pdp-review-score">
        <strong>{total ? scoreFormat.format(summary.average) : '—'}</strong>
        <span>{total} đánh giá</span>
      </div>
      <ul className="pdp-review-distribution" aria-label="Số lượt đánh giá theo số sao">
        {[...scores].reverse().map((score) => {
          const count = summary?.distribution?.[score] ?? 0;
          return (
            <li key={score}>
              <span>
                {score} <Icon name="star" />
                <span className="sr-only"> sao</span>
              </span>
              <div className="pdp-review-bar" aria-hidden="true">
                <span style={{ width: `${total ? (count / total) * 100 : 0}%` }} />
              </div>
              <span>{count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReviewEditor({ path, existing, onSaved, onCancel }) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    if (!rating || saving) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(path, { method: 'PUT', body: { rating, comment: comment.trim() || null } });
      onSaved();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="pdp-review-editor" id={editorId} onSubmit={save}>
      <fieldset disabled={saving}>
        <legend>{existing ? 'Sửa đánh giá của bạn' : 'Đánh giá của bạn'}</legend>
        <div className="pdp-review-picker" onMouseLeave={() => setHovered(0)}>
          {scores.map((score) => (
            <label
              key={score}
              className={(hovered || rating) >= score ? 'is-filled' : ''}
              onMouseEnter={() => setHovered(score)}
            >
              <input
                type="radio"
                name="rating"
                value={score}
                checked={score === rating}
                onChange={() => setRating(score)}
                aria-label={`${score} sao`}
                required
              />
              <Icon name="star" />
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="pdp-review-comment">Nhận xét (không bắt buộc)</label>
      <textarea
        id="pdp-review-comment"
        rows="4"
        maxLength={1500}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        disabled={saving}
      />
      {error && (
        <p className="pdp-review-error" role="alert">
          {error}
        </p>
      )}
      <div className="pdp-review-actions">
        <button type="submit" className="btn btn-gold" disabled={!rating || saving}>
          {saving ? 'Đang lưu…' : 'Lưu đánh giá'}
        </button>
        <button type="button" className="btn btn-outline" onClick={onCancel} disabled={saving}>
          Hủy
        </button>
      </div>
    </form>
  );
}

export default function ProductReviews({ productId }) {
  const { user, loading: checkingLogin } = useAuth();
  const location = useLocation();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(location.hash === `#${editorId}`);
  const [saved, setSaved] = useState(false);
  const path = `/products/${encodeURIComponent(productId)}/reviews`;
  const { data, meta, loading, refreshing, error, reload } = useApiResource(`${path}?page=${page}`, {
    keepPreviousData: true,
  });
  const existing = meta?.my_review;

  function finishEditing() {
    setEditing(false);
    setSaved(true);
    setPage(1);
    reload();
  }

  return (
    <section className="pdp-reviews" aria-labelledby="pdp-reviews-title" id="danh-gia">
      <header className="pdp-reviews-heading">
        <h2 id="pdp-reviews-title">Đánh giá sản phẩm</h2>
        {!checkingLogin &&
          (user ? (
            <button
              type="button"
              className="btn btn-outline"
              aria-expanded={editing}
              disabled={loading || Boolean(error)}
              onClick={() => {
                setEditing(!editing);
                setSaved(false);
              }}
            >
              {existing ? 'Sửa đánh giá' : 'Viết đánh giá'}
            </button>
          ) : (
            <Link
              className="btn btn-outline"
              to="/login"
              state={{ from: `${location.pathname}${location.search}#${editorId}` }}
            >
              Đăng nhập để đánh giá
            </Link>
          ))}
      </header>
      {saved && (
        <p className="pdp-review-saved" role="status">
          Đã lưu đánh giá của bạn.
        </p>
      )}
      {user && editing && !loading && !error && (
        <ReviewEditor
          key={`${user.id}:${existing?.id ?? 'new'}`}
          path={path}
          existing={existing}
          onSaved={finishEditing}
          onCancel={() => setEditing(false)}
        />
      )}
      {loading ? (
        <Loader text="Đang tải đánh giá…" />
      ) : error ? (
        <div className="pdp-review-empty" role="alert">
          <p>Chưa tải được đánh giá.</p>
          <button type="button" className="btn btn-outline" onClick={reload}>
            Thử lại
          </button>
        </div>
      ) : (
        <div
          className={`pdp-reviews-grid${refreshing ? ' mfc-refreshing' : ''}`}
          aria-busy={refreshing || undefined}
        >
          <ReviewSummary summary={meta?.summary} />
          <div className="pdp-review-list">
            {data?.length ? (
              <ul>
                {data.map((review) => (
                  <li key={review.id}>
                    <article className="pdp-review-card">
                      <header>
                        <div>
                          <strong>{review.author}</strong>
                          <StarScore rating={review.rating} />
                        </div>
                        {review.updated_at && (
                          <time dateTime={review.updated_at}>
                            {dateFormat.format(new Date(review.updated_at))}
                          </time>
                        )}
                      </header>
                      {review.comment && <p>{review.comment}</p>}
                    </article>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pdp-review-empty">Sản phẩm này chưa có đánh giá.</p>
            )}
            <Pagination meta={meta} onChange={setPage} label="Phân trang đánh giá" />
          </div>
        </div>
      )}
    </section>
  );
}
