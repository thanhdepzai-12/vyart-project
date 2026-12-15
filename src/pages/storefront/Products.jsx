import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CatalogGrid, SortSelect, Tabs } from '../../components/storefront/Catalog';
import { Icon, Overlay } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import { currency } from '../../utils/shop';
import { r2AssetUrl } from '../../utils/assets';

const PRICE_PRESETS = [
  { id: 'all', label: 'Tất cả mức giá', min: '', max: '' },
  { id: 'under-5m', label: 'Dưới 5 triệu', min: '', max: '5000000' },
  { id: '5m-15m', label: '5 – 15 triệu', min: '5000000', max: '15000000' },
  { id: '15m-30m', label: '15 – 30 triệu', min: '15000000', max: '30000000' },
  { id: 'over-30m', label: 'Trên 30 triệu', min: '30000000', max: '' },
];

function formatPriceRangeChip(minPrice, maxPrice) {
  const preset = PRICE_PRESETS.find((p) => p.id !== 'all' && p.min === minPrice && p.max === maxPrice);
  if (preset) return preset.label;
  if (minPrice && maxPrice) return `${currency(Number(minPrice))} – ${currency(Number(maxPrice))}`;
  if (minPrice) return `Từ ${currency(Number(minPrice))}`;
  if (maxPrice) return `Đến ${currency(Number(maxPrice))}`;
  return '';
}

function SidebarFilterControls({
  sort,
  onSortChange,
  minPrice,
  maxPrice,
  onSelectPreset,
  onMinPriceChange,
  onMaxPriceChange,
  inStock,
  onInStockChange,
  onSale,
  onOnSaleChange,
  bestSeller,
  onBestSellerChange,
  hasAnyFilter,
  onResetAll,
}) {
  const activePresetId = useMemo(() => {
    const found = PRICE_PRESETS.find((p) => p.min === minPrice && p.max === maxPrice);
    return found ? found.id : 'custom';
  }, [minPrice, maxPrice]);

  return (
    <div className="mfc-filter-panel">
      <div className="mfc-filter-panel-head">
        <span className="mfc-filter-heading">
          <Icon name="sliders" /> BỘ LỌC
        </span>
        {hasAnyFilter && (
          <button type="button" className="mfc-filter-reset-link" onClick={onResetAll}>
            Đặt lại
          </button>
        )}
      </div>

      {/* A. Sắp xếp */}
      <div className="mfc-filter-section">
        <h3 className="mfc-filter-label">Sắp xếp theo</h3>
        <SortSelect value={sort} onChange={onSortChange} />
      </div>

      {/* C. Khoảng giá */}
      <div className="mfc-filter-section">
        <h3 className="mfc-filter-label">Khoảng giá</h3>
        <div className="mfc-price-presets" role="group" aria-label="Mốc giá nhanh">
          {PRICE_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={`mfc-price-chip${active ? ' active' : ''}`}
                aria-pressed={active}
                onClick={() => onSelectPreset(preset.min, preset.max)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="mfc-price-inputs">
          <label className="mfc-price-input-box">
            <span>Từ (₫)</span>
            <input
              type="number"
              min="0"
              step="500000"
              placeholder="0"
              value={minPrice}
              onChange={(e) => onMinPriceChange(e.target.value.replace(/[^\d]/g, ''))}
            />
          </label>
          <span className="mfc-price-dash" aria-hidden="true">
            –
          </span>
          <label className="mfc-price-input-box">
            <span>Đến (₫)</span>
            <input
              type="number"
              min="0"
              step="500000"
              placeholder="Không giới hạn"
              value={maxPrice}
              onChange={(e) => onMaxPriceChange(e.target.value.replace(/[^\d]/g, ''))}
            />
          </label>
        </div>
      </div>

      {/* D. Trạng thái sản phẩm */}
      <div className="mfc-filter-section">
        <h3 className="mfc-filter-label">Trạng thái sản phẩm</h3>
        <div className="mfc-status-checks">
          <label className={`mfc-check-row${inStock ? ' checked' : ''}`}>
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => onInStockChange(e.target.checked)}
            />
            <span>Chỉ hiện còn hàng</span>
          </label>

          <label className={`mfc-check-row${onSale ? ' checked' : ''}`}>
            <input
              type="checkbox"
              checked={onSale}
              onChange={(e) => onOnSaleChange(e.target.checked)}
            />
            <span>Đang giảm giá</span>
          </label>

          <label className={`mfc-check-row${bestSeller ? ' checked' : ''}`}>
            <input
              type="checkbox"
              checked={bestSeller}
              onChange={(e) => onBestSellerChange(e.target.checked)}
            />
            <span>Sản phẩm nổi bật</span>
          </label>
        </div>
      </div>
    </div>
  );
}

export default function Products() {
  const [params, setParams] = useSearchParams();
  const type = params.get('tab') === 'accessories' ? 'accessories' : 'products';

  const [sort, setSort] = useState('default');
  const [searchInput, setSearchInput] = useState('');
  const [queryText, setQueryText] = useState('');
  const [brandId, setBrandId] = useState('');

  // Price range (draft inputs debounced automatically into applied filters)
  const [minPriceInput, setMinPriceInput] = useState('');
  const [maxPriceInput, setMaxPriceInput] = useState('');
  const [appliedMinPrice, setAppliedMinPrice] = useState('');
  const [appliedMaxPrice, setAppliedMaxPrice] = useState('');

  // Status toggles (instant auto-apply)
  const [inStock, setInStock] = useState(false);
  const [onSale, setOnSale] = useState(false);
  const [bestSeller, setBestSeller] = useState(false);

  // Mobile drawer & summary
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [summary, setSummary] = useState({ total: 0, count: 0, loading: true });

  const brands = useApiResource('/brands', { watchCatalog: true });
  const brandList = useMemo(() => (Array.isArray(brands.data) ? brands.data : []), [brands.data]);
  const brandTrackRef = useRef(null);

  // Debounce custom price input changes so typing auto-applies smoothly
  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedMinPrice(minPriceInput);
      setAppliedMaxPrice(maxPriceInput);
    }, 350);
    return () => clearTimeout(timer);
  }, [minPriceInput, maxPriceInput]);

  const handleSelectPricePreset = useCallback((min, max) => {
    setMinPriceInput(min);
    setMaxPriceInput(max);
    setAppliedMinPrice(min);
    setAppliedMaxPrice(max);
  }, []);

  const handleSummary = useCallback((next) => {
    setSummary(next);
  }, []);

  const filters = useMemo(() => {
    const next = {};
    if (queryText) next.q = queryText;
    if (brandId) next.brand_id = brandId;
    if (appliedMinPrice) next.min_price = appliedMinPrice;
    if (appliedMaxPrice) next.max_price = appliedMaxPrice;
    if (inStock) next.in_stock = 1;
    if (onSale) next.on_sale = 1;
    if (bestSeller) next.is_featured = 1;
    return next;
  }, [queryText, brandId, appliedMinPrice, appliedMaxPrice, inStock, onSale, bestSeller]);

  const selectedBrand = useMemo(
    () => brandList.find((b) => String(b.id) === String(brandId)) || null,
    [brandList, brandId],
  );

  const activeChips = useMemo(() => {
    const chips = [];
    if (queryText) {
      chips.push({
        key: 'q',
        label: `Từ khóa: "${queryText}"`,
        remove: () => {
          setSearchInput('');
          setQueryText('');
        },
      });
    }
    if (brandId) {
      chips.push({
        key: 'brand',
        label: `Thương hiệu: ${selectedBrand?.name || brandId}`,
        remove: () => setBrandId(''),
      });
    }
    if (appliedMinPrice || appliedMaxPrice) {
      chips.push({
        key: 'price',
        label: `Giá: ${formatPriceRangeChip(appliedMinPrice, appliedMaxPrice)}`,
        remove: () => handleSelectPricePreset('', ''),
      });
    }
    if (inStock) {
      chips.push({
        key: 'in_stock',
        label: 'Còn hàng',
        remove: () => setInStock(false),
      });
    }
    if (onSale) {
      chips.push({
        key: 'on_sale',
        label: 'Đang giảm giá',
        remove: () => setOnSale(false),
      });
    }
    if (bestSeller) {
      chips.push({
        key: 'best_seller',
        label: 'Nổi bật',
        remove: () => setBestSeller(false),
      });
    }
    return chips;
  }, [
    queryText,
    brandId,
    selectedBrand,
    appliedMinPrice,
    appliedMaxPrice,
    inStock,
    onSale,
    bestSeller,
    handleSelectPricePreset,
  ]);

  const sidebarFilterCount = useMemo(() => {
    let n = 0;
    if (appliedMinPrice || appliedMaxPrice) n += 1;
    if (inStock) n += 1;
    if (onSale) n += 1;
    if (bestSeller) n += 1;
    if (sort !== 'default') n += 1;
    return n;
  }, [appliedMinPrice, appliedMaxPrice, inStock, onSale, bestSeller, sort]);

  const hasAnyFilter = activeChips.length > 0 || sort !== 'default';

  function resetAllFilters() {
    setSort('default');
    setSearchInput('');
    setQueryText('');
    setBrandId('');
    handleSelectPricePreset('', '');
    setInStock(false);
    setOnSale(false);
    setBestSeller(false);
  }

  function scrollBrandStrip(direction) {
    const el = brandTrackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 240, behavior: 'smooth' });
  }

  const filterControlsProps = {
    sort,
    onSortChange: setSort,
    minPrice: minPriceInput,
    maxPrice: maxPriceInput,
    onSelectPreset: handleSelectPricePreset,
    onMinPriceChange: setMinPriceInput,
    onMaxPriceChange: setMaxPriceInput,
    inStock,
    onInStockChange: setInStock,
    onSale,
    onOnSaleChange: setOnSale,
    bestSeller,
    onBestSellerChange: setBestSeller,
    hasAnyFilter,
    onResetAll: resetAllFilters,
  };

  return (
    <>
      <div className="container mfc-banner-wrap">
        <section className="product-banner mfc-hero-product-banner">
          <div className="mfc-banner-stage">
            <img
              className="mfc-banner-hero-img"
              src={
                type === 'products'
                  ? r2AssetUrl('optimized/hero-camera-ltr.webp')
                  : r2AssetUrl('optimized/hero-accessories-ltr.webp')
              }
              fetchPriority="high"
              alt={type === 'products' ? 'Máy ảnh' : 'Phụ kiện'}
            />
            <img
              className="mfc-banner-reflection"
              src={
                type === 'products'
                  ? r2AssetUrl('optimized/hero-camera-ltr.webp')
                  : r2AssetUrl('optimized/hero-accessories-ltr.webp')
              }
              alt=""
              aria-hidden="true"
            />
          </div>
          <h1 className="banner-title">
            {type === 'products' ? 'Máy ảnh' : 'Ống kính và phụ kiện'}
          </h1>
        </section>
      </div>

      <div className="container">
        <div className="product-page-layout mfc-catalog-layout">
          {/* Desktop Sticky Glass Filter Sidebar */}
          <aside className="sidebar mfc-filter-sidebar" aria-label="Bộ lọc sản phẩm">
            <SidebarFilterControls {...filterControlsProps} />
          </aside>

          <div className="product-grid-container full-width">
            {/* Row 1: Single-line Tabs + Wide Search Bar + Mobile Filter Trigger */}
            <div className="mfc-products-topbar">
              <Tabs
                active={type}
                onChange={(tab) =>
                  setParams((current) => {
                    current.set('tab', tab);
                    return current;
                  })
                }
              />

              <form
                className="mfc-wide-search"
                role="search"
                onSubmit={(event) => {
                  event.preventDefault();
                  setQueryText(searchInput.trim());
                }}
              >
                <div className="mfc-search-input-wrap">
                  <Icon name="magnifying-glass" className="mfc-search-icon" />
                  <input
                    type="search"
                    name="q"
                    maxLength={100}
                    aria-label="Tên hoặc mã sản phẩm"
                    placeholder="Nhập tên hoặc mã sản phẩm"
                    value={searchInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchInput(val);
                      if (val === '') setQueryText('');
                    }}
                  />
                  {searchInput && (
                    <button
                      type="button"
                      className="mfc-search-clear-btn"
                      aria-label="Xóa từ khóa tìm kiếm"
                      onClick={() => {
                        setSearchInput('');
                        setQueryText('');
                      }}
                    >
                      <Icon name="xmark" />
                    </button>
                  )}
                </div>
                <button type="submit" className="btn btn-gold mfc-search-submit">
                  Tìm sản phẩm
                </button>
                <button
                  type="button"
                  className="btn btn-outline mfc-mobile-filter-btn"
                  onClick={() => setDrawerOpen(true)}
                >
                  <Icon name="sliders" />
                  <span>Bộ lọc</span>
                  {sidebarFilterCount > 0 && (
                    <span className="mfc-filter-count-badge">{sidebarFilterCount}</span>
                  )}
                </button>
              </form>
            </div>

            {/* Row 2: Horizontal Slideable Brand Tag Rail */}
            {brandList.length > 0 && (
              <div className="mfc-brand-strip-wrap" aria-label="Lọc theo thương hiệu">
                <button
                  type="button"
                  className="mfc-brand-arrow"
                  aria-label="Thương hiệu trước"
                  onClick={() => scrollBrandStrip(-1)}
                >
                  <Icon name="chevron-left" />
                </button>
                <div className="mfc-brand-track" ref={brandTrackRef}>
                  <button
                    type="button"
                    className={`mfc-brand-tag${brandId === '' ? ' active' : ''}`}
                    aria-pressed={brandId === ''}
                    onClick={() => setBrandId('')}
                  >
                    Tất cả thương hiệu
                  </button>
                  {brandList.map((brand) => {
                    const active = String(brandId) === String(brand.id);
                    return (
                      <button
                        key={brand.id}
                        type="button"
                        className={`mfc-brand-tag${active ? ' active' : ''}`}
                        aria-pressed={active}
                        onClick={() => setBrandId(active ? '' : String(brand.id))}
                      >
                        {brand.name}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="mfc-brand-arrow"
                  aria-label="Thương hiệu tiếp theo"
                  onClick={() => scrollBrandStrip(1)}
                >
                  <Icon name="chevron-right" />
                </button>
              </div>
            )}

            {/* Row 3: Result Count + Active Filter Chips */}
            <div className="mfc-filter-summary-bar">
              <div className="mfc-result-count">
                {summary.loading ? (
                  <span>Đang tải sản phẩm…</span>
                ) : (
                  <>
                    Hiển thị <strong>{summary.total}</strong> sản phẩm
                  </>
                )}
              </div>

              {activeChips.length > 0 && (
                <div className="mfc-active-chips" aria-label="Bộ lọc đang áp dụng">
                  {activeChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      className="mfc-active-chip"
                      onClick={chip.remove}
                      title={`Bỏ lọc ${chip.label}`}
                    >
                      <span>{chip.label}</span>
                      <Icon name="xmark" />
                    </button>
                  ))}
                  <button
                    type="button"
                    className="mfc-clear-all-btn"
                    onClick={resetAllFilters}
                  >
                    Đặt lại tất cả
                  </button>
                </div>
              )}
            </div>

            <CatalogGrid
              type={type}
              sort={sort}
              filters={filters}
              perPage={16}
              alwaysShowPagination
              keepShelfLayout
              onSummary={handleSummary}
            />
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer reusing MYFCam Overlay */}
      {drawerOpen && (
        <Overlay
          title="Bộ lọc sản phẩm"
          className="mfc-filter-drawer"
          close={() => setDrawerOpen(false)}
        >
          <SidebarFilterControls {...filterControlsProps} />
          <div className="mfc-drawer-footer">
            <button
              type="button"
              className="btn btn-gold full-width"
              onClick={() => setDrawerOpen(false)}
            >
              Xem {summary.total} sản phẩm
            </button>
          </div>
        </Overlay>
      )}
    </>
  );
}
