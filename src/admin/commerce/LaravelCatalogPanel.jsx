import { useState } from 'react';
import { Field, Overlay } from '../../components/UI';
import Pagination from '../../components/Pagination';
import useApiResource from '../../hooks/useApiResource';
import { productsPath } from '../../services/commerceService';
import { productImageSrc, productImageSrcSet } from '../../utils/assets';
import { currency, formatDate } from '../../utils/shop';
import { ConfirmAction, SearchField } from '../Shared';
import {
  dashButton,
  dashPrimary,
  formValues,
  optionalNumber,
  Records,
  useAccess,
  useAdminAction,
} from './shared';

function showCatalogImageFallback({ currentTarget: image }) {
  const fallback = productImageSrc();
  if (!image.hasAttribute('srcset') && image.getAttribute('src') === fallback) return;
  image.removeAttribute('srcset');
  image.src = fallback;
}

export default function LaravelCatalogPanel({ type }) {
  const can = useAccess();
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const resource = useApiResource(productsPath({ type, page, q: query }, true), {
    keepPreviousData: true,
  });
  const { busy: rowBusy, run: runRow } = useAdminAction(resource.reload);

  return (
    <section className="dash-panel mfc-admin-section" aria-busy={resource.refreshing || undefined}>
      <form
        className="dash-form dash-toolbar dash-catalog-search"
        role="search"
        onSubmit={(event) => {
          const values = formValues(event);
          setPage(1);
          setQuery(values.q);
        }}
      >
        <SearchField label="Tìm theo tên hoặc SKU" name="q" />
        <button className={dashButton} type="submit">
          Tìm sản phẩm
        </button>
        {can('catalog.manage') && (
          <button
            className={dashPrimary}
            type="button"
            onClick={() => setEditor({ id: null, kind: 'product' })}
          >
            Thêm sản phẩm
          </button>
        )}
      </form>
      <Records resource={resource} empty="Chưa có sản phẩm.">
        {(item) => (
          <article key={item.id} className="mfc-admin-record">
            <div className="dash-catalog-item">
              <span className="dash-thumbnail">
                <img
                  src={productImageSrc(item.img)}
                  srcSet={productImageSrcSet(item.img)}
                  sizes="56px"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={showCatalogImageFallback}
                />
              </span>
              <div>
                <strong>{item.title}</strong>
                <p>
                  {item.sku} ·{' '}
                  {item.currentPrice === null ? 'Chỉ cho thuê' : currency(item.currentPrice)} · Tồn
                  kho {item.stock ?? '—'}
                </p>
              </div>
            </div>
            <div className="mfc-commerce-actions">
              {can('catalog.manage') && (
                <button
                  className={dashButton}
                  onClick={() => setEditor({ id: item.id, kind: 'product' })}
                >
                  Sửa sản phẩm
                </button>
              )}
              {can('inventory.manage') && (
                <button
                  className={dashButton}
                  onClick={() => setEditor({ id: item.id, kind: 'inventory' })}
                >
                  Quản lý kho
                </button>
              )}
              {can('catalog.manage') && (
                <button
                  type="button"
                  className="dash-button danger"
                  disabled={rowBusy}
                  onClick={() => setRemoveTarget(item)}
                >
                  Xóa sản phẩm
                </button>
              )}
            </div>
          </article>
        )}
      </Records>
      <Pagination admin meta={resource.meta} onChange={setPage} />
      {editor && (
        <Overlay
          title={
            editor.kind === 'inventory'
              ? 'Quản lý kho'
              : editor.id
                ? 'Sửa sản phẩm'
                : 'Thêm sản phẩm'
          }
          className="dash-dialog"
          close={() => setEditor(null)}
        >
          <CatalogEditor
            key={editor.kind + editor.id}
            editor={editor}
            type={type}
            reload={resource.reload}
            onArchive={setRemoveTarget}
            close={() => setEditor(null)}
          />
        </Overlay>
      )}
      {removeTarget && (
        <ConfirmAction
          title={editor ? 'Lưu trữ sản phẩm' : 'Xóa sản phẩm'}
          question={
            editor
              ? `Bạn có muốn lưu trữ ${removeTarget.title} không?`
              : `Bạn có muốn xóa ${removeTarget.title} không?`
          }
          note="Sản phẩm sẽ được chuyển vào lưu trữ và gỡ khỏi cửa hàng."
          icon="trash-can"
          confirmLabel={editor ? 'Xác nhận lưu trữ' : 'Xác nhận xóa'}
          pendingLabel={editor ? 'Đang lưu trữ...' : 'Đang xóa...'}
          danger
          action={async () => {
            if (!(await runRow(`/admin/products/${removeTarget.id}`, 'DELETE'))) return false;
            setEditor(null);
          }}
          close={() => setRemoveTarget(null)}
        />
      )}
    </section>
  );
}

function CatalogEditor({ editor, type, reload, onArchive, close }) {
  const path = editor.id ? `/admin/products/${editor.id}` : null;
  const product = useApiResource(path);
  const categories = useApiResource(editor.kind === 'product' ? '/admin/catalog/categories' : null);
  const brands = useApiResource(editor.kind === 'product' ? '/admin/catalog/brands' : null);
  const history = useApiResource(editor.kind === 'inventory' && path ? path + '/stock' : null, {
    keepPreviousData: true,
  });
  const units = useApiResource(editor.kind === 'inventory' && path ? path + '/units' : null, {
    keepPreviousData: true,
  });
  const can = useAccess();
  const { busy, run } = useAdminAction(() => {
    reload();
    product.reload();
    history.reload();
    units.reload();
  });
  const item = product.data;
  const error = product.error || categories.error || brands.error;
  if (error)
    return (
      <p className="dash-error-note" role="alert">
        {error.message}
      </p>
    );
  if (product.loading || categories.loading || brands.loading)
    return <p role="status">Đang tải…</p>;

  if (editor.kind === 'inventory')
    return (
      <div className="dash-form">
        <p>Tồn kho {item.stock}</p>
        {item.rental_price ? (
          <form
            onSubmit={(event) => {
              const body = formValues(event);
              void run(path + '/units', 'POST', body);
            }}
          >
            <Field label="Mã thiết bị hoặc serial" name="serial" maxLength={100} required />
            <button className={dashPrimary} disabled={busy}>
              Thêm thiết bị
            </button>
          </form>
        ) : (
          <form
            onSubmit={(event) => {
              const body = formValues(event);
              void run(path + '/stock', 'POST', { ...body, delta: Number(body.delta) });
            }}
          >
            <Field
              label="Số lượng thay đổi (+ nhập, − xuất)"
              name="delta"
              type="number"
              step="1"
              required
            />
            <Field label="Lý do" name="reason" maxLength={191} required />
            <button className={dashPrimary} disabled={busy}>
              Ghi nhận nhập/xuất
            </button>
          </form>
        )}
        <h3>Thiết bị</h3>
        <Records resource={units} empty="Chưa có mã thiết bị.">
          {(unit) => (
            <div key={unit.id} className="mfc-admin-record">
              <span>
                {unit.serial} ·{' '}
                {unit.status === 'available'
                  ? 'Sẵn sàng'
                  : unit.status === 'maintenance'
                    ? 'Bảo trì'
                    : 'Đã giữ bán hoặc đã bán'}
              </span>
              {can('rentals.manage') && ['available', 'maintenance'].includes(unit.status) && (
                <button
                  type="button"
                  className={dashButton}
                  disabled={busy}
                  onClick={() =>
                    void run(path + '/units/' + unit.id + '/maintenance', 'PATCH', {
                      maintenance: unit.status === 'available',
                    })
                  }
                >
                  {unit.status === 'available' ? 'Đưa vào bảo trì' : 'Kết thúc bảo trì'}
                </button>
              )}
            </div>
          )}
        </Records>
        <h3>Lịch sử kho</h3>
        <Records resource={history} empty="Chưa có biến động kho.">
          {(row) => (
            <p key={row.id}>
              {formatDate(row.created_at)} · {row.delta > 0 ? '+' : ''}
              {row.delta} · {row.reason} · Tồn {row.stock_after}
            </p>
          )}
        </Records>
      </div>
    );

  const categoryOptions = (categories.data || []).filter(
    (row) => row.collection_type === type || row.id === item?.category_id,
  );
  return (
    <div className="dash-form">
      <form
        id="mfc-product-admin-form"
        onSubmit={async (event) => {
          const form = formValues(event);
          const { image, ...fields } = form;
          const body = {
            ...fields,
            category_id: Number(form.category_id),
            brand_id: optionalNumber(form.brand_id),
            sale_price: optionalNumber(form.sale_price),
            old_price: optionalNumber(form.old_price),
            rental_price: optionalNumber(form.rental_price),
            rental_deposit: Number(form.rental_deposit),
            low_stock_threshold: Number(form.low_stock_threshold),
            is_active: Boolean(form.is_active),
            is_featured: Boolean(form.is_featured),
            specifications: Object.fromEntries(
              form.specifications
                .split('\n')
                .filter((line) => line.includes(':'))
                .map((line) => {
                  const colon = line.indexOf(':');
                  return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
                }),
            ),
          };
          let payload = body;
          if (!path && image?.size) {
            payload = new FormData();
            const multipart = {
              ...body,
              is_active: Number(body.is_active),
              is_featured: Number(body.is_featured),
              specifications: JSON.stringify(body.specifications),
            };
            for (const [name, value] of Object.entries(multipart)) {
              if (value != null) payload.append(name, String(value));
            }
            payload.append('image', image);
          }
          if (await run(path || '/admin/products', path ? 'PATCH' : 'POST', payload)) close();
        }}
      >
        <div className="dash-form-grid">
          <Field
            label="Tên sản phẩm"
            name="name"
            defaultValue={item?.title}
            maxLength={255}
            required
          />
          <Field label="SKU" name="sku" defaultValue={item?.sku} required />
          <Field
            label="Slug"
            name="slug"
            defaultValue={item?.slug}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            required
          />
          <Field
            label="Danh mục"
            name="category_id"
            as="select"
            defaultValue={item?.category_id ?? ''}
            required
          >
            <option value="">Chọn danh mục</option>
            {categoryOptions.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Field>
          <Field
            label="Thương hiệu"
            name="brand_id"
            as="select"
            defaultValue={item?.brand_id ?? ''}
          >
            <option value="">Chưa xác định</option>
            {brands.data?.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Field>
          <Field
            label="Tình trạng"
            name="condition"
            as="select"
            defaultValue={item?.condition || 'new'}
          >
            <option value="new">Mới</option>
            <option value="used">Đã sử dụng</option>
          </Field>
          <Field
            label="Giá bán (VND)"
            name="sale_price"
            type="number"
            min="0"
            defaultValue={item?.currentPrice ?? ''}
          />
          <Field
            label="Giá cũ (VND)"
            name="old_price"
            type="number"
            min="0"
            defaultValue={item?.oldPrice ?? ''}
          />
          <Field
            label="Giá thuê mỗi ngày (VND)"
            name="rental_price"
            type="number"
            min="1"
            defaultValue={item?.rental_price ?? ''}
          />
          <Field
            label="Tiền cọc (VND)"
            name="rental_deposit"
            type="number"
            min="0"
            defaultValue={item?.rental_deposit ?? 0}
          />
          <Field
            label="Ngưỡng cảnh báo kho"
            name="low_stock_threshold"
            type="number"
            min="0"
            defaultValue={item?.low_stock_threshold ?? 3}
          />
        </div>
        {!categoryOptions.length && (
          <p role="status">Tạo danh mục phù hợp trong mục Danh mục &amp; Thương hiệu trước.</p>
        )}
        <Field
          label="Mô tả"
          name="description"
          as="textarea"
          defaultValue={item?.description || ''}
        />
        <Field
          label="Thông số mỗi dòng theo dạng Tên: Giá trị"
          name="specifications"
          as="textarea"
          defaultValue={Object.entries(item?.specifications || {})
            .map(([key, value]) => key + ': ' + value)
            .join('\n')}
        />
        {!path && (
          <Field
            label="Ảnh sản phẩm (không bắt buộc)"
            name="image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
          />
        )}
        <label>
          <input name="is_active" type="checkbox" defaultChecked={item?.is_active ?? true} /> Hiển
          thị
        </label>{' '}
        <label>
          <input name="is_featured" type="checkbox" defaultChecked={item?.isBestSeller ?? false} />{' '}
          Nổi bật
        </label>
        <div className="dash-form-footer">
          {path && (
            <button
              type="button"
              className="dash-button danger"
              disabled={busy}
              onClick={() => onArchive(item)}
            >
              Lưu trữ sản phẩm
            </button>
          )}
          <button className={dashPrimary} disabled={busy}>
            Lưu sản phẩm
          </button>
        </div>
      </form>
      {path && (
        <form
          className="mfc-admin-record"
          onSubmit={(event) => {
            event.preventDefault();
            void run(path + '/images', 'POST', new FormData(event.currentTarget));
          }}
        >
          <Field
            label="Ảnh sản phẩm"
            name="image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
          />
          <label>
            <input type="checkbox" name="primary" value="1" /> Dùng làm ảnh đại diện
          </label>
          <button className={dashButton} disabled={busy}>
            Tải ảnh lên
          </button>
        </form>
      )}
    </div>
  );
}
