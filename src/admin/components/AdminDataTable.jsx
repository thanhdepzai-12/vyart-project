import { useState } from 'react';
import { Icon } from '../../components/common/UI';

export default function DataTable({
  columns,
  rows,
  label,
  empty = 'Không có dữ liệu phù hợp.',
  rowKey = 'id',
}) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [sort, setSort] = useState({ key: '', direction: 1 });
  const activeColumn = columns.find((column) => column.key === sort.key);
  const ordered = activeColumn?.sort
    ? [...rows].sort((a, b) => {
        const first = activeColumn.sort(a);
        const second = activeColumn.sort(b);
        return (
          (typeof first === 'number'
            ? first - second
            : String(first ?? '').localeCompare(String(second ?? ''), 'vi', { numeric: true })) *
          sort.direction
        );
      })
    : rows;
  const pages = Math.max(1, Math.ceil(ordered.length / size));
  const current = Math.min(page, pages);
  const start = (current - 1) * size;
  return (
    <>
      <div className="dash-table-scroll">
        <table className="dash-table" aria-label={label}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    column.sort
                      ? sort.key === column.key
                        ? sort.direction === 1
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                      : undefined
                  }
                >
                  {column.sort ? (
                    <button
                      className="dash-sort"
                      onClick={() => {
                        setSort({
                          key: column.key,
                          direction: sort.key === column.key ? -sort.direction : 1,
                        });
                        setPage(1);
                      }}
                    >
                      {column.label}
                      <Icon name="sort" />
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!rows.length ? (
              <tr>
                <td colSpan={columns.length}>
                  <div className="dash-empty">
                    <Icon name="inbox" />
                    <strong>{empty}</strong>
                    <span>Thử thay đổi bộ lọc hoặc thêm dữ liệu mới.</span>
                  </div>
                </td>
              </tr>
            ) : (
              ordered.slice(start, start + size).map((row) => (
                <tr key={row[rowKey]}>
                  {columns.map((column) => (
                    <td key={column.key} className={column.className || ''}>
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="dash-pagination">
        <span>
          {rows.length ? `${start + 1}–${Math.min(start + size, rows.length)}` : '0'} /{' '}
          {rows.length} bản ghi
        </span>
        <div>
          <label>
            Số dòng{' '}
            <select
              aria-label={`Số dòng ${label}`}
              value={size}
              onChange={(event) => {
                setSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {[10, 20, 50].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <button
            className="dash-icon-button"
            aria-label={`Trang trước ${label}`}
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
          >
            <Icon name="chevron-left" />
          </button>
          <span>
            {current} / {pages}
          </span>
          <button
            className="dash-icon-button"
            aria-label={`Trang sau ${label}`}
            disabled={current >= pages}
            onClick={() => setPage(current + 1)}
          >
            <Icon name="chevron-right" />
          </button>
        </div>
      </div>
    </>
  );
}
