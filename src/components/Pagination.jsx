function buildPageNumbers(current, last) {
  if (last <= 7) {
    return Array.from({ length: last }, (_, idx) => idx + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(last - 1, current + 1);
  if (start > 2) pages.push('ellipsis-left');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < last - 1) pages.push('ellipsis-right');
  pages.push(last);
  return pages;
}

export default function Pagination({
  meta,
  onChange,
  admin = false,
  alwaysShow = false,
  disabled = false,
  label = 'Phân trang sản phẩm',
}) {
  const current = Math.max(1, Number(meta?.current_page || 1));
  const last = Math.max(1, Number(meta?.last_page || 1));

  if (!meta) return null;
  if (!alwaysShow && last <= 1) return null;

  if (admin) {
    return (
      <nav className="dash-pagination" aria-label="Phân trang">
        <button
          type="button"
          className="dash-button secondary"
          disabled={disabled || current <= 1}
          onClick={() => onChange(current - 1)}
        >
          Trang trước
        </button>
        <span aria-live="polite">
          Trang {current} / {last}
        </span>
        <button
          type="button"
          className="dash-button secondary"
          disabled={disabled || current >= last}
          onClick={() => onChange(current + 1)}
        >
          Trang sau
        </button>
      </nav>
    );
  }

  const pages = buildPageNumbers(current, last);

  return (
    <nav className="mfc-pagination" aria-label={label}>
      <button
        type="button"
        className="btn btn-outline mfc-page-nav"
        disabled={disabled || current <= 1}
        onClick={() => onChange(current - 1)}
      >
        Trang trước
      </button>

      <div className="mfc-page-numbers">
        {pages.map((entry) =>
          typeof entry === 'string' ? (
            <span key={entry} className="mfc-page-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={`mfc-page-btn${entry === current ? ' active' : ''}`}
              disabled={disabled}
              aria-current={entry === current ? 'page' : undefined}
              onClick={() => entry !== current && onChange(entry)}
            >
              {entry}
            </button>
          ),
        )}
      </div>

      <span className="mfc-page-status" aria-live="polite">
        Trang {current} / {last}
      </span>

      <button
        type="button"
        className="btn btn-outline mfc-page-nav"
        disabled={disabled || current >= last}
        onClick={() => onChange(current + 1)}
      >
        Trang sau
      </button>
    </nav>
  );
}
