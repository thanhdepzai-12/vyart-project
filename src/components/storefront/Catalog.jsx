import { memo, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { currency, sortItems } from '../../utils/shop';
import { productImageSrc, productImageSrcSet } from '../../utils/assets';
import { Empty, ErrorMessage, Loader } from '../common/UI';
import useApiResource from '../../hooks/useApiResource';
import { productsPath } from '../../services/commerceService';
import Pagination from '../common/Pagination';

const STORE_LIST_FIELDS =
  'id,sku,slug,title,brand,category_id,collectionType,currentPrice,oldPrice,isBestSeller,isOutOfStock,availableStock,is_active,purchases,img';

function useStoreProducts(type, filters = {}) {
  const resource = useApiResource(
    productsPath({ type, fields: STORE_LIST_FIELDS, ...filters }),
    { watchCatalog: true },
  );
  const items = useMemo(
    () => (resource.data ?? []).filter((item) => !item.isOutOfStock),
    [resource.data],
  );
  return { ...resource, items };
}

function chunkItems(list, size, minimumLength = 0) {
  const rows = [];
  const length = Math.max(list.length, minimumLength);
  for (let i = 0; i < length; i += size) {
    rows.push(list.slice(i, i + size));
  }
  return rows;
}

function TagBarcode({ code }) {
  const digits = String(code || '00000000')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 10);
  return (
    <span className="mfc-tag-barcode" aria-hidden="true">
      <svg viewBox="0 0 64 22" width="54" height="19" preserveAspectRatio="none">
        <rect x="0" y="0" width="2.5" height="22" fill="#111" />
        <rect x="4" y="0" width="1.2" height="22" fill="#111" />
        <rect x="7" y="0" width="3" height="22" fill="#111" />
        <rect x="12" y="0" width="1.5" height="22" fill="#111" />
        <rect x="15" y="0" width="1.2" height="22" fill="#111" />
        <rect x="18" y="0" width="3.2" height="22" fill="#111" />
        <rect x="23" y="0" width="1.2" height="22" fill="#111" />
        <rect x="26" y="0" width="2.2" height="22" fill="#111" />
        <rect x="30" y="0" width="1.5" height="22" fill="#111" />
        <rect x="33.5" y="0" width="3.5" height="22" fill="#111" />
        <rect x="39" y="0" width="1.2" height="22" fill="#111" />
        <rect x="42" y="0" width="2.4" height="22" fill="#111" />
        <rect x="46" y="0" width="1.3" height="22" fill="#111" />
        <rect x="49" y="0" width="3" height="22" fill="#111" />
        <rect x="54" y="0" width="1.2" height="22" fill="#111" />
        <rect x="57" y="0" width="2.2" height="22" fill="#111" />
        <rect x="61" y="0" width="3" height="22" fill="#111" />
      </svg>
      <span className="mfc-tag-barcode-num">{digits || 'VYART'}</span>
    </span>
  );
}

const ProductCard = memo(function ProductCard({
  item,
  meta = false,
  spotlight = 'spotlight',
  shelf = false,
  priority = false,
}) {
  const hasDiscount = Number(item.oldPrice) > Number(item.currentPrice ?? 0);
  const featured = item.isBestSeller && !item.isOutOfStock;
  const badge = featured ? 'Nổi bật' : hasDiscount && !item.isOutOfStock ? 'Giảm giá' : null;

  return (
    <Link
      className={`product-card ${shelf ? 'product-card-shelf' : ''} ${item.isOutOfStock ? 'is-out-of-stock' : ''}`}
      aria-disabled={!!item.isOutOfStock}
      tabIndex={item.isOutOfStock ? -1 : undefined}
      onClick={(event) => {
        if (item.isOutOfStock) event.preventDefault();
      }}
      to={`/product-detail?id=${encodeURIComponent(item.id)}&type=${item.collectionType === 'accessories' ? 'accessories' : 'products'}`}
    >
      {item.isOutOfStock && (
        <div className="out-of-stock-overlay">
          <span className="status-tag status-red">TẠM HẾT HÀNG</span>
        </div>
      )}
      {!shelf && <div className={spotlight} />}
      <div className="product-img product-card-media">
        {!shelf && <span className="product-price-cord" aria-hidden="true" />}
        <img
          src={productImageSrc(item.img)}
          srcSet={productImageSrcSet(item.img)}
          alt={item.title}
          width="420"
          height="420"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
        />
        {!shelf && (
          <span className={`product-price-tag${hasDiscount ? ' has-old-price' : ''}`}>
            <span className="current-price">
              <span className="visually-hidden">Giá hiện tại </span>
              {currency(item.currentPrice)}
            </span>
            {hasDiscount && (
              <del className="old-price">
                <span className="visually-hidden">Giá cũ </span>
                {currency(item.oldPrice)}
              </del>
            )}
          </span>
        )}
      </div>

      {shelf ? (
        <div className="mfc-shelf-tag">
          <span className="mfc-tag-ribbon" aria-hidden="true" />
          <div className="mfc-tag-card">
            <span className="mfc-tag-slot" aria-hidden="true" />
            <div className="mfc-tag-sticker">
              <div className="mfc-tag-head">
                <div className="mfc-tag-info">
                  <div className="product-title">{item.title}</div>
                  <div className="mfc-tag-sub">
                    {item.sku && <span className="mfc-tag-sku">SKU {item.sku}</span>}
                    {meta && (
                      <span className="meta-sold">Đã bán: {Number(item.purchases || 0)}</span>
                    )}
                  </div>
                </div>
                <TagBarcode code={item.sku || item.id} />
              </div>

              <div className="mfc-tag-price-row">
                <span className="current-price">
                  <span className="visually-hidden">Giá hiện tại </span>
                  {currency(item.currentPrice)}
                </span>
                {hasDiscount && (
                  <del className="old-price">
                    <span className="visually-hidden">Giá cũ </span>
                    {currency(item.oldPrice)}
                  </del>
                )}
                {meta && badge && (
                  <span
                    className={`status-tag meta-tag mfc-tag-badge ${featured ? 'is-best' : 'is-sale'}`}
                  >
                    {badge}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="product-title">{item.title}</div>
          {meta && (
            <div className="product-meta">
              {badge && (
                <span className={`status-tag meta-tag ${featured ? 'status-gold gold-tag' : 'status-red red-tag'}`}>
                  {badge}
                </span>
              )}
              <span className="meta-sold">Đã bán: {Number(item.purchases || 0)}</span>
            </div>
          )}
        </>
      )}
    </Link>
  );
});

function ProductShelfWall({
  items,
  meta = false,
  featured = false,
  refreshing = false,
  reservedSlots = 0,
  eagerCount = 4,
}) {
  const tiersPerRack = featured ? 2 : 4;
  const desktopCapacity = tiersPerRack * 4;
  const mobileCapacity = tiersPerRack * 2;
  const racks = chunkItems(items, desktopCapacity, reservedSlots);
  return (
    <div
      className={`products-grid mfc-shelf-wall${featured ? ' mfc-shelf-wall-featured' : ''}${reservedSlots ? ' mfc-shelf-wall-fixed' : ''}${refreshing ? ' is-refreshing' : ''}`}
    >
      {racks.map((rackItems, rackIndex) => (
        <div
          key={`rack-${rackIndex}`}
          className="mfc-shelf-layout mfc-shelf-rack"
          data-shelf-rows={reservedSlots ? tiersPerRack : Math.ceil(rackItems.length / 4)}
        >
          {chunkItems(rackItems, mobileCapacity, reservedSlots ? desktopCapacity : 0).map(
            (mobileItems, mobileIndex) => (
              <div
                key={`mobile-${rackIndex}-${mobileIndex}`}
                className="mfc-shelf-layout mfc-shelf-rack-mobile"
                data-shelf-rows={reservedSlots ? tiersPerRack : Math.ceil(mobileItems.length / 2)}
              >
                {mobileItems.map((item, slotIndex) => {
                  const globalIndex =
                    rackIndex * desktopCapacity + mobileIndex * mobileCapacity + slotIndex;
                  return (
                    <ProductCard
                      key={item.id ?? `slot-${rackIndex}-${mobileIndex}-${slotIndex}`}
                      item={item}
                      meta={meta}
                      shelf
                      priority={globalIndex < eagerCount}
                    />
                  );
                })}
              </div>
            ),
          )}
        </div>
      ))}
    </div>
  );
}

export function FeaturedCameras() {
  const { items, loading, error } = useStoreProducts('products', { sort: 'latest' });
  if (loading) return <Loader text="Đang tải máy ảnh…" />;
  if (error) return <ErrorMessage error={error} />;
  const best = items.filter((item) => item.isBestSeller);
  const featured = best.concat(items.filter((item) => !item.isBestSeller)).slice(0, 8);
  if (!featured.length) return <Empty>Chưa có máy ảnh để hiển thị.</Empty>;
  return <ProductShelfWall items={featured} featured />;
}
export function FeaturedAccessories() {
  const { items, loading, error } = useStoreProducts('accessories', { sort: 'latest' });
  const best = items.filter((item) => item.isBestSeller);
  const featured = (best.length ? best : items).slice(0, 6);
  return (
    <section id="featured-gear" className="slider-section" aria-labelledby="featured-gear-title">
      <div className="container">
        <div className="slider-header">
          <h2 id="featured-gear-title" className="section-title">
            Phụ kiện nổi bật
          </h2>
        </div>
        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorMessage error={error} />
        ) : !featured.length ? (
          <Empty>Chưa có phụ kiện để hiển thị.</Empty>
        ) : (
          <ShelfCarousel items={featured} trackId="featured-gear-track" label="Phụ kiện" />
        )}
      </div>
    </section>
  );
}

function shelfCapacity(phoneSlots) {
  if (window.innerWidth <= 480) return phoneSlots;
  return window.innerWidth <= 768 ? 2 : 4;
}

function ShelfCarousel({ items, trackId, label, phoneSlots = 1 }) {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(() => shelfCapacity(phoneSlots));
  useEffect(() => {
    const resize = () => setVisible(shelfCapacity(phoneSlots));
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [phoneSlots]);
  const max = Math.max(0, items.length - visible);
  const current = Math.min(index, max);

  return (
    <div className="slider-wrapper mfc-gear-slider">
      <button
        type="button"
        className="slider-btn prev-btn"
        aria-label={`${label} trước`}
        aria-controls={trackId}
        disabled={!max}
        onClick={() => setIndex(current <= 0 ? max : current - 1)}
      >
        ❮
      </button>
      <div className="featured-viewport mfc-shelf-layout mfc-gear-shelf">
        <div
          id={trackId}
          className="featured-track"
          style={{ transform: `translateX(-${current * (100 / visible)}%)` }}
        >
          {items.map((item, slideIndex) => (
            <div
              key={item.id}
              className="featured-slide"
              inert={slideIndex < current || slideIndex >= current + visible}
            >
              <ProductCard item={item} shelf />
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="slider-btn next-btn"
        aria-label={`${label} tiếp theo`}
        aria-controls={trackId}
        disabled={!max}
        onClick={() => setIndex(current >= max ? 0 : current + 1)}
      >
        ❯
      </button>
    </div>
  );
}

export function RelatedProducts({ type, productId, categoryId }) {
  const { items, loading, error } = useStoreProducts(type, { sort: 'bestseller', per_page: 13 });
  const related = items.filter((item) => String(item.id) !== String(productId));
  if (categoryId != null) {
    const sameCategory = (item) => Number(String(item.category_id) === String(categoryId));
    related.sort((left, right) => sameCategory(right) - sameCategory(left));
  }
  if (!loading && !error && !related.length) return null;

  return (
    <section className="container pdp-related" aria-labelledby="pdp-related-title">
      <h2 id="pdp-related-title">Sản phẩm tương tự</h2>
      {loading ? (
        <Loader text="Đang tải sản phẩm tương tự…" />
      ) : error ? (
        <ErrorMessage error={error} />
      ) : (
        <ShelfCarousel
          items={related}
          trackId="pdp-related-track"
          label="Sản phẩm"
          phoneSlots={2}
        />
      )}
    </section>
  );
}
export function Tabs({ active, onChange }) {
  return (
    <div className="mfc-tab-buttons" aria-label="Danh mục sản phẩm">
      {[
        ['products', 'MÁY ẢNH'],
        ['accessories', 'PHỤ KIỆN'],
      ].map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={active === key ? 'active' : ''}
          aria-pressed={active === key}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function SortSelect({ value, onChange }) {
  return (
    <select
      className="sort-select"
      aria-label="Sắp xếp sản phẩm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="default">Mặc định</option>
      <option value="price-asc">Giá thấp đến cao</option>
      <option value="price-desc">Giá cao đến thấp</option>
      <option value="purchases">Nhiều lượt mua nhất</option>
    </select>
  );
}
export function CatalogGrid({
  type,
  sort,
  filters = {},
  perPage = 16,
  alwaysShowPagination = false,
  keepShelfLayout = false,
  onSummary,
}) {
  const filterKey = `${type}:${sort}:${perPage}:${JSON.stringify(filters)}`;
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;

  const { items, loading, error, meta } = useStoreProducts(type, {
    ...filters,
    sort: sort === 'purchases' ? 'bestseller' : sort === 'default' ? 'latest' : sort,
    page,
    per_page: perPage,
  });

  // Keep previous shelf & price tags mounted while new filter results load (no remount/flicker!)
  const [stable, setStable] = useState(() => ({
    items,
    meta,
    initialized: !loading && !error,
  }));

  useEffect(() => {
    if (!loading && !error) {
      const lastPage = Number(meta?.last_page || 0);
      if (lastPage > 0 && page > lastPage) {
        setPageState({ filterKey, page: lastPage });
        return;
      }
      setStable({ items, meta, initialized: true });
    }
  }, [items, meta, loading, error, page, filterKey]);

  const activeItems = !loading && !error ? items : stable.items;
  const activeMeta = !loading && !error ? meta : stable.meta;
  const hasLoadedOnce = stable.initialized || (!loading && !error);
  const isRefreshing = loading && hasLoadedOnce;

  useEffect(() => {
    if (!onSummary) return;
    const total = Number.isFinite(Number(activeMeta?.total))
      ? Number(activeMeta.total)
      : activeItems.length;
    onSummary({ total, count: activeItems.length, loading: !hasLoadedOnce });
  }, [activeItems.length, activeMeta?.total, hasLoadedOnce, onSummary]);

  function handlePageChange(nextPage) {
    setPageState({ filterKey, page: nextPage });
    const anchor = document.querySelector('.mfc-products-topbar');
    if (anchor) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  if (!hasLoadedOnce && loading) return <Loader />;
  if (error && !hasLoadedOnce) return <ErrorMessage error={error} />;
  const emptyMessage = <Empty>Không tìm thấy sản phẩm phù hợp. Bạn có thể đổi từ khóa hoặc bộ lọc.</Empty>;
  if (!activeItems.length && !keepShelfLayout) {
    return emptyMessage;
  }

  return (
    <>
      {error && <ErrorMessage error={error} />}
      <ProductShelfWall
        items={sortItems(activeItems, sort)}
        meta
        refreshing={isRefreshing}
        reservedSlots={keepShelfLayout ? perPage : 0}
      />
      {activeItems.length ? (
        <Pagination
          meta={activeMeta || { current_page: page, last_page: 1 }}
          onChange={handlePageChange}
          alwaysShow={alwaysShowPagination}
        />
      ) : (
        emptyMessage
      )}
    </>
  );
}
