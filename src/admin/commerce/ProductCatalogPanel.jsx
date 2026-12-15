import { useState } from 'react';
import { Field, Icon, Overlay } from '../../components/common/UI';
import FileUpload from '../../components/common/FileUpload';
import Pagination from '../../components/common/Pagination';
import useApiResource from '../../hooks/useApiResource';
import { productsPath } from '../../services/commerceService';
import { productImageSrc, productImageSrcSet } from '../../utils/assets';
import { currency, formatDate } from '../../utils/shop';
import { ConfirmAction, SearchField } from '../components/AdminSharedUI';
import {
  dashButton,
  dashPrimary,
  formValues,
  optionalNumber,
  Records,
  useAdminAccess,
  useAdminAction,
} from './commerceAdminHelpers';

function showCatalogImageFallback({ currentTarget: image }) {
  const fallback = productImageSrc();
  if (!image.hasAttribute('srcset') && image.getAttribute('src') === fallback) return;
  image.removeAttribute('srcset');
  image.src = fallback;
}

export default function LaravelCatalogPanel({ type }) {
  const isAdmin = useAdminAccess();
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
        {isAdmin && (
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
                  {item.currentPrice === null ? 'Chưa có giá bán' : currency(item.currentPrice)} · Tồn
                  kho {item.stock ?? '—'}
                </p>
              </div>
            </div>
            <div className="mfc-commerce-actions">
              {isAdmin && (
                <button
                  className={dashButton}
                  onClick={() => setEditor({ id: item.id, kind: 'product' })}
                >
                  Sửa sản phẩm
                </button>
              )}
              {isAdmin && (
                <button
                  className={dashButton}
                  onClick={() => setEditor({ id: item.id, kind: 'inventory' })}
                >
                  Quản lý kho
                </button>
              )}
              {isAdmin && (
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
          className={
            editor.kind === 'inventory' ? 'dash-dialog dash-inventory-dialog' : 'dash-dialog'
          }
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

const SPEC_PRESETS = {
  products: [
    {
      id: 'camera-mirrorless',
      label: 'Bộ mẫu Máy ảnh',
      keys: ['Cảm biến', 'Ngàm ống kính', 'Độ phân giải', 'Quay video', 'ISO', 'Trọng lượng', 'Bảo hành'],
    },
    {
      id: 'camera-instant',
      label: 'Bộ mẫu Instax / Compact',
      keys: ['Loại máy', 'Khổ phim / Cảm biến', 'Pin', 'Trọng lượng', 'Bảo hành'],
    },
  ],
  accessories: [
    {
      id: 'lens',
      label: 'Bộ mẫu Ống kính (Lens)',
      keys: ['Ngàm tương thích', 'Tiêu cự', 'Khẩu độ', 'Đường kính filter', 'Trọng lượng', 'Bảo hành'],
    },
    {
      id: 'flash-gear',
      label: 'Bộ mẫu Đèn / Phụ kiện',
      keys: ['Loại phụ kiện', 'Tương thích', 'Công suất / Dung lượng', 'Kết nối', 'Bảo hành'],
    },
  ],
};

function makeSpecRows(specifications) {
  const entries = Object.entries(specifications || {});
  if (!entries.length) return [{ id: 'spec-0', key: '', value: '' }];
  return entries.map(([key, value], index) => ({
    id: `spec-${index}`,
    key: String(key ?? ''),
    value: String(value ?? ''),
  }));
}

function ProductForm({ item, path, type, categoryOptions, brands, busy, run, onArchive, close }) {
  const [activeTab, setActiveTab] = useState('general');
  const [specRows, setSpecRows] = useState(() => makeSpecRows(item?.specifications));
  const [nextSpecSeq, setNextSpecSeq] = useState(() =>
    Math.max(1, Object.keys(item?.specifications || {}).length + 1),
  );

  const filledSpecCount = specRows.filter((row) => row.key.trim() && row.value.trim()).length;
  const presets = SPEC_PRESETS[type] || SPEC_PRESETS.products;

  function addSpecRow(initialKey = '') {
    if (specRows.length >= 50) return;
    const id = `spec-${nextSpecSeq}`;
    setNextSpecSeq((value) => value + 1);
    setSpecRows((prev) => [...prev, { id, key: initialKey, value: '' }]);
  }

  function updateSpecRow(id, field, nextValue) {
    setSpecRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: nextValue } : row)),
    );
  }

  function removeSpecRow(id) {
    setSpecRows((prev) => {
      const next = prev.filter((row) => row.id !== id);
      return next.length ? next : [{ id: `spec-${nextSpecSeq}`, key: '', value: '' }];
    });
  }

  function applyPreset(keys) {
    setSpecRows((prev) => {
      const nonEmpty = prev.filter((row) => row.key.trim() || row.value.trim());
      const existingKeys = new Set(nonEmpty.map((row) => row.key.trim().toLowerCase()));
      let seq = nextSpecSeq;
      const additions = [];
      for (const presetKey of keys) {
        if (nonEmpty.length + additions.length >= 50) break;
        if (!existingKeys.has(presetKey.toLowerCase())) {
          additions.push({ id: `spec-${seq++}`, key: presetKey, value: '' });
        }
      }
      setNextSpecSeq(seq);
      const merged = [...nonEmpty, ...additions];
      return merged.length ? merged : [{ id: `spec-${seq}`, key: '', value: '' }];
    });
  }

  return (
    <div className="dash-form">
      <div className="mfc-catalog-tabs" role="tablist" aria-label="Phân mục thông tin sản phẩm">
        <button
          type="button"
          role="tab"
          id="mfc-prod-tab-general"
          aria-selected={activeTab === 'general'}
          aria-controls="mfc-prod-panel-general"
          className={`mfc-catalog-tab${activeTab === 'general' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('general')}
        >
          <Icon name="box-open" />
          <span>Thông tin chung</span>
        </button>
        <button
          type="button"
          role="tab"
          id="mfc-prod-tab-specs"
          aria-selected={activeTab === 'specs'}
          aria-controls="mfc-prod-panel-specs"
          className={`mfc-catalog-tab${activeTab === 'specs' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('specs')}
        >
          <Icon name="sliders" />
          <span>Thông số kỹ thuật</span>
          <span className="mfc-catalog-tab-count">{filledSpecCount}</span>
        </button>
      </div>

      <form
        id="mfc-product-admin-form"
        onInvalid={() => setActiveTab('general')}
        onSubmit={async (event) => {
          const form = formValues(event);
          const { image, ...fields } = form;
          const specifications = Object.fromEntries(
            specRows
              .map((row) => [row.key.trim(), row.value.trim()])
              .filter(([key, value]) => key !== '' && value !== ''),
          );
          const body = {
            ...fields,
            category_id: Number(form.category_id),
            brand_id: optionalNumber(form.brand_id),
            sale_price: optionalNumber(form.sale_price),
            old_price: optionalNumber(form.old_price),
            low_stock_threshold: Number(form.low_stock_threshold),
            ...(!path ? { stock: Number(form.stock ?? 1) } : {}),
            is_active: Boolean(form.is_active),
            is_featured: Boolean(form.is_featured),
            specifications,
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
        <div
          id="mfc-prod-panel-general"
          role="tabpanel"
          aria-labelledby="mfc-prod-tab-general"
          hidden={activeTab !== 'general'}
        >
          <div className="dash-form-grid">
            <Field
              label="Tên sản phẩm"
              name="name"
              defaultValue={item?.title}
              maxLength={255}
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
            {!path && (
              <Field
                label="Số lượng tồn kho"
                name="stock"
                type="number"
                min="0"
                defaultValue={1}
                required
              />
            )}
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
          {!path && (
            <div className="mfc-catalog-upload-field">
              <FileUpload
                label="Ảnh sản phẩm (không bắt buộc)"
                name="image"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                formats="JPG, PNG hoặc WebP"
                limitMb={8}
                disabled={busy}
              />
            </div>
          )}
          <div className="mfc-sw-check-group mfc-catalog-flags">
            <label className="mfc-sw-check">
              <input name="is_active" type="checkbox" defaultChecked={item?.is_active ?? true} />
              <span>Hiển thị</span>
            </label>
            <label className="mfc-sw-check">
              <input
                name="is_featured"
                type="checkbox"
                defaultChecked={item?.isBestSeller ?? false}
              />
              <span>Nổi bật</span>
            </label>
          </div>
        </div>

        <div
          id="mfc-prod-panel-specs"
          role="tabpanel"
          aria-labelledby="mfc-prod-tab-specs"
          className="mfc-spec-panel"
          hidden={activeTab !== 'specs'}
        >
          <div className="mfc-spec-head">
            <div>
              <h4>Thiết lập thông số kỹ thuật</h4>
              <p>
                Nhập từng cặp <strong>Tên thông số</strong> và <strong>Giá trị</strong> để hiển thị
                bảng thông số đẹp trên trang chi tiết sản phẩm.
              </p>
            </div>
            <div className="mfc-spec-presets" aria-label="Mẫu thông số nhanh">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="mfc-spec-preset-btn"
                  disabled={busy}
                  onClick={() => applyPreset(preset.keys)}
                >
                  <Icon name="wand-magic-sparkles" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mfc-spec-list">
            <div className="mfc-spec-col-head" aria-hidden="true">
              <span>Tên thông số</span>
              <span>Giá trị</span>
              <span />
            </div>
            {specRows.map((row, index) => (
              <div key={row.id} className="mfc-spec-row">
                <input
                  type="text"
                  aria-label={`Tên thông số ${index + 1}`}
                  placeholder="VD: Cảm biến, Ngàm ống kính..."
                  maxLength={120}
                  value={row.key}
                  disabled={busy}
                  onChange={(event) => updateSpecRow(row.id, 'key', event.target.value)}
                />
                <input
                  type="text"
                  aria-label={`Giá trị thông số ${index + 1}`}
                  placeholder="VD: APS-C CMOS 24.2 MP"
                  maxLength={500}
                  value={row.value}
                  disabled={busy}
                  onChange={(event) => updateSpecRow(row.id, 'value', event.target.value)}
                />
                <button
                  type="button"
                  className="mfc-spec-remove-btn"
                  aria-label={`Xóa thông số ${index + 1}`}
                  disabled={busy}
                  onClick={() => removeSpecRow(row.id)}
                >
                  <Icon name="trash-can" />
                </button>
              </div>
            ))}
          </div>

          <div className="mfc-spec-toolbar">
            <button
              type="button"
              className={dashButton}
              disabled={busy || specRows.length >= 50}
              onClick={() => addSpecRow()}
            >
              <Icon name="plus" /> Thêm thông số
            </button>
            <span className="mfc-spec-counter">
              {filledSpecCount} / 50 thông số sẽ được lưu
            </span>
          </div>
        </div>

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
      {path && activeTab === 'general' && (
        <form
          className="mfc-admin-record mfc-catalog-image-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            if (await run(path + '/images', 'POST', new FormData(form))) form.reset();
          }}
        >
          <FileUpload
            label="Ảnh sản phẩm"
            name="image"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            formats="JPG, PNG hoặc WebP"
            limitMb={8}
            disabled={busy}
            required
          />
          <div className="mfc-catalog-image-actions">
            <label className="mfc-sw-check">
              <input type="checkbox" name="primary" value="1" />
              <span>Dùng làm ảnh đại diện</span>
            </label>
            <button className={dashButton} disabled={busy}>
              Tải ảnh lên
            </button>
          </div>
        </form>
      )}
    </div>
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

  if (editor.kind === 'inventory') {
    return (
      <InventoryManager
        item={item}
        path={path}
        units={units}
        history={history}
        busy={busy}
        run={run}
      />
    );
  }

  const categoryOptions = (categories.data || []).filter(
    (row) => row.collection_type === type || row.id === item?.category_id,
  );
  return (
    <ProductForm
      key={item?.id ?? 'new'}
      item={item}
      path={path}
      type={type}
      categoryOptions={categoryOptions}
      brands={brands}
      busy={busy}
      run={run}
      onArchive={onArchive}
      close={close}
    />
  );
}

const QUICK_DELTAS = [1, 5, 10, -1, -5];
const UNIT_STATUS = {
  available: { tone: 'ok', label: 'Sẵn sàng' },
  maintenance: { tone: 'warning', label: 'Bảo trì' },
  sale_reserved: { tone: 'warning', label: 'Đang giữ hàng' },
  sold: { tone: 'muted', label: 'Đã bán' },
};

function InventoryManager({ item, path, units, history, busy, run }) {
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');

  const stock = Number(item.stock ?? 0);
  const threshold = Number(item.low_stock_threshold ?? 3);
  const stockState =
    stock <= 0
      ? { tone: 'danger', label: 'Hết hàng' }
      : stock <= threshold
        ? { tone: 'warning', label: 'Sắp hết hàng' }
        : { tone: 'ok', label: 'Sẵn sàng bán' };

  const unitRows = units.data ?? [];
  const historyRows = history.data ?? [];
  const managedBySerial = item.rental_price != null || unitRows.length > 0;
  const canAdjustStock = !managedBySerial && Array.isArray(units.data) && !busy;

  async function handleStockSubmit(event) {
    event.preventDefault();
    if (!canAdjustStock) return;
    if (await run(path + '/stock', 'POST', { delta: Number(delta), reason: reason.trim() })) {
      setDelta('');
      setReason('');
    }
  }

  return (
    <div className="dash-form mfc-inv">
      <section className="mfc-inv-summary" aria-label="Tổng quan tồn kho sản phẩm">
        <div className="mfc-inv-product">
          <span className="dash-thumbnail mfc-inv-thumb">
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
          <div className="mfc-inv-product-meta">
            <strong>{item.title}</strong>
            <div className="mfc-inv-meta-line">
              {item.sku && <span className="mfc-inv-sku">{item.sku}</span>}
              <span>Ngưỡng cảnh báo: {threshold}</span>
              {item.currentPrice !== null && item.currentPrice !== undefined && (
                <span>{currency(item.currentPrice)}</span>
              )}
            </div>
          </div>
        </div>
        <div className="mfc-inv-stock-box">
          <span className="mfc-inv-stock-label">Tồn kho hiện tại</span>
          <div className="mfc-inv-stock-row">
            <strong className="mfc-inv-stock-value">{stock.toLocaleString('vi-VN')}</strong>
            <span className={`mfc-inv-pill is-${stockState.tone}`}>{stockState.label}</span>
          </div>
        </div>
      </section>

      <section className="mfc-inv-card" aria-labelledby="mfc-inv-adjust-heading">
        <header className="mfc-inv-card-head">
          <div>
            <h3 id="mfc-inv-adjust-heading">Điều chỉnh tồn kho</h3>
            <p>
              {managedBySerial
                ? 'Sản phẩm này đang được quản lý theo mã thiết bị.'
                : 'Nhập số dương để nhập kho hoặc số âm để xuất kho, kèm lý do đối soát.'}
            </p>
          </div>
        </header>

        {!managedBySerial && (
          <form className="mfc-inv-adjust-form" onSubmit={(event) => void handleStockSubmit(event)}>
            <div className="mfc-inv-adjust-grid">
              <div className="mfc-inv-delta-col">
                <Field
                  label="Số lượng thay đổi (+ nhập, − xuất)"
                  name="delta"
                  type="number"
                  step="1"
                  placeholder="VD: 10 hoặc -2"
                  value={delta}
                  onChange={(event) => setDelta(event.target.value)}
                  required
                />
                <div className="mfc-inv-presets" role="group" aria-label="Chọn nhanh số lượng">
                  {QUICK_DELTAS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      className={`mfc-inv-preset${Number(delta) === step ? ' is-selected' : ''}${step > 0 ? ' is-in' : ' is-out'}`}
                      aria-pressed={Number(delta) === step}
                      onClick={() => setDelta(String(step))}
                    >
                      {step > 0 ? `+${step}` : step}
                    </button>
                  ))}
                </div>
              </div>
              <Field
                label="Lý do"
                name="reason"
                placeholder="VD: Nhập lô hàng mới, kiểm kê thực tế..."
                maxLength={191}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              />
            </div>
            <div className="mfc-inv-form-actions">
              <span className="mfc-inv-preview-note">
                {delta !== '' && Number.isInteger(Number(delta)) && Number(delta) !== 0
                  ? `Tồn kho sau điều chỉnh: ${(stock + Number(delta)).toLocaleString('vi-VN')}`
                  : 'Mọi thao tác nhập/xuất đều được lưu vào lịch sử kho bên dưới.'}
              </span>
              <button type="submit" className={dashPrimary} disabled={!canAdjustStock}>
                <Icon name="check" /> Ghi nhận nhập/xuất
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="mfc-inv-card" aria-labelledby="mfc-inv-units-heading">
        <header className="mfc-inv-card-head">
          <div>
            <h3 id="mfc-inv-units-heading">Thiết bị</h3>
            <p>Danh sách mã serial gắn với sản phẩm.</p>
          </div>
          <span className="mfc-inv-count">{unitRows.length} mã</span>
        </header>
        {units.loading && !unitRows.length ? (
          <p className="mfc-inv-empty" role="status">
            Đang tải danh sách thiết bị…
          </p>
        ) : units.error ? (
          <p className="dash-error-note" role="alert">
            {units.error.message}
          </p>
        ) : !unitRows.length ? (
          <div className="mfc-inv-empty">Chưa có mã thiết bị.</div>
        ) : (
          <div
            className={`mfc-inv-unit-list${units.refreshing ? ' dash-refreshing' : ''}`}
            aria-busy={units.refreshing || undefined}
          >
            {unitRows.map((unit) => {
              const status = UNIT_STATUS[unit.status] ?? { tone: 'muted', label: 'Chưa rõ trạng thái' };
              return (
                <div key={unit.id} className="mfc-inv-unit-row">
                  <div className="mfc-inv-unit-info">
                    <code className="mfc-inv-serial">{unit.serial}</code>
                    <span className={`mfc-inv-pill is-${status.tone}`}>{status.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="mfc-inv-card" aria-labelledby="mfc-inv-history-heading">
        <header className="mfc-inv-card-head">
          <div>
            <h3 id="mfc-inv-history-heading">Lịch sử kho</h3>
            <p>Theo dõi chi tiết từng lượt nhập kho, xuất bán và hoàn kho.</p>
          </div>
          <span className="mfc-inv-count">{historyRows.length} lượt</span>
        </header>
        {history.loading && !historyRows.length ? (
          <p className="mfc-inv-empty" role="status">
            Đang tải lịch sử kho…
          </p>
        ) : history.error ? (
          <p className="dash-error-note" role="alert">
            {history.error.message}
          </p>
        ) : !historyRows.length ? (
          <div className="mfc-inv-empty">Chưa có biến động kho.</div>
        ) : (
          <div
            className={`mfc-inv-ledger-wrap${history.refreshing ? ' dash-refreshing' : ''}`}
            aria-busy={history.refreshing || undefined}
          >
            <table className="mfc-inv-ledger">
              <thead>
                <tr>
                  <th scope="col">Ngày</th>
                  <th scope="col">Biến động</th>
                  <th scope="col">Lý do</th>
                  <th scope="col" className="is-num">
                    Tồn sau
                  </th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((row) => {
                  const positive = Number(row.delta) > 0;
                  return (
                    <tr key={row.id}>
                      <td className="mfc-inv-col-date">{formatDate(row.created_at)}</td>
                      <td className="mfc-inv-col-delta">
                        <span className={`mfc-inv-delta-badge ${positive ? 'is-in' : 'is-out'}`}>
                          {positive ? `+${row.delta}` : row.delta}
                        </span>
                      </td>
                      <td className="mfc-inv-col-reason">{row.reason}</td>
                      <td className="mfc-inv-col-stock is-num">
                        {Number(row.stock_after ?? 0).toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
