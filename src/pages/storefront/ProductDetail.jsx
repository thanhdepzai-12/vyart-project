import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useShop } from '../../state/ShopContext';
import { currency } from '../../utils/shop';
import { productImageSrc, productImageSrcSet } from '../../utils/assets';
import { RelatedProducts } from '../../components/storefront/Catalog';
import ProductReviews from '../../components/storefront/ProductReviews';
import { ErrorMessage, Icon, Loader } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import { findCachedProductPreview } from '../../services/apiClient';
import { productPath } from '../../services/commerceService';
import '../../styles/product-detail.css';

function ProductGallery({ item }) {
  const [selected, setSelected] = useState(0);
  const primary = item.detail_img || item.img;
  const images = new Map();
  if (primary) images.set(primary, item.img || primary);
  for (const image of item.images ?? []) {
    if (image.url) images.set(image.url, image.card_url || images.get(image.url) || image.url);
  }
  const urls = [...images.keys()];
  const views =
    urls.length > 1
      ? urls.map((url, index) => ({ url, crop: 'full', label: `Xem ảnh ${index + 1}` }))
      : [{ url: urls[0], crop: 'full', label: 'Xem ảnh toàn bộ' }];
  if (urls.length === 1) {
    views.push(
      { url: urls[0], crop: 'left', label: 'Xem cận cảnh bên trái' },
      { url: urls[0], crop: 'right', label: 'Xem cận cảnh bên phải' },
    );
  }
  const current = selected < views.length ? selected : 0;
  const { url, crop } = views[current];
  const src = productImageSrc(url);
  const srcSet = productImageSrcSet(url, 'detail');

  return (
    <div className="pdp-gallery" role="group" aria-label="Ảnh sản phẩm">
      <div className="pdp-stage" data-view={crop}>
        <div className="pdp-stage-frame">
          <img
            className="product-main-img"
            src={src}
            srcSet={srcSet}
            alt={item.title}
            fetchPriority="high"
          />
          <img className="pdp-reflection" src={src} srcSet={srcSet} alt="" aria-hidden="true" />
        </div>
      </div>
      <div className="pdp-thumbnails" role="group" aria-label="Chọn ảnh sản phẩm">
        {views.map((view, index) => (
          <button
            key={`${view.url}:${view.crop}`}
            type="button"
            data-view={view.crop}
            aria-label={view.label}
            aria-pressed={index === current}
            onClick={() => setSelected(index)}
          >
            <img
              src={productImageSrc(images.get(view.url))}
              srcSet={productImageSrcSet(images.get(view.url))}
              alt=""
              decoding="async"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ProductDetail() {
  const [params] = useSearchParams();
  const id = params.get('id');
  const type = params.get('type') === 'accessories' ? 'accessories' : 'products';
  const key = `${type}:${id}`;
  const navigate = useNavigate();
  const { addToCart } = useShop();
  const detailPath = id ? productPath(id, type) : null;
  const { data: fetchedItem, loading, error } = useApiResource(detailPath, { watchCatalog: true });
  const previewItem = useMemo(
    () => (id && !fetchedItem && !error ? findCachedProductPreview(id, type) : null),
    [id, type, fetchedItem, error],
  );
  const item = fetchedItem || (error?.status === 404 ? null : previewItem);
  if (!id)
    return (
      <div className="empty-state">
        <p>Liên kết thiếu mã sản phẩm.</p>
        <Link className="btn btn-gold" to="/products">
          Xem sản phẩm
        </Link>
      </div>
    );
  if (loading && !item) return <Loader text="Đang tải chi tiết sản phẩm…" />;
  if (error && error.status !== 404 && !item) return <ErrorMessage error={error} />;
  if (!item)
    return (
      <div className="empty-state">
        <p>Không tìm thấy sản phẩm này.</p>
        <Link className="btn btn-gold" to="/products">
          Xem sản phẩm
        </Link>
      </div>
    );
  const category = type === 'products' ? 'Máy ảnh' : 'Phụ kiện';
  const catalogPath = type === 'products' ? '/products' : '/products?tab=accessories';
  const specs = Object.entries(item.specifications || {});
  const forSale = item.currentPrice != null;
  const rawAvailableStock = item.availableStock ?? item.stock;
  const availableStock =
    rawAvailableStock != null && Number.isFinite(Number(rawAvailableStock))
      ? Math.max(0, Number(rawAvailableStock))
      : null;

  return (
    <>
      <section className="container pdp-page" aria-labelledby="pdp-title">
        <nav className="pdp-breadcrumb" aria-label="Đường dẫn sản phẩm">
          <Link to="/" aria-label="Trang chủ">
            <Icon name="house" />
          </Link>
          <Icon name="chevron-right" />
          <Link to={catalogPath}>{category}</Link>
          <Icon name="chevron-right" />
          <span aria-current="page">Chi tiết sản phẩm</span>
        </nav>

        <div className="pdp-grid">
          <ProductGallery key={key} item={item} />
          <div className="pdp-info">
            <span className="pdp-category">{item.brand || category}</span>
            <h1 id="pdp-title">{item.title}</h1>
            <div className="pdp-price">
              <strong>{forSale ? currency(item.currentPrice) : 'Chưa mở bán'}</strong>
              {forSale && Number(item.oldPrice) > Number(item.currentPrice) && (
                <del>{currency(item.oldPrice)}</del>
              )}
            </div>
            {(forSale || item.purchases > 0) && (
              <div className="pdp-availability">
                {forSale && (
                  <span className={item.isOutOfStock ? 'is-unavailable' : 'is-available'}>
                    {item.isOutOfStock
                      ? 'Tạm hết hàng'
                      : availableStock != null && availableStock > 0
                        ? `Còn hàng (${availableStock.toLocaleString('vi-VN')} sản phẩm)`
                        : 'Còn hàng'}
                  </span>
                )}
                {item.purchases > 0 && <span>Đã bán {Number(item.purchases)}</span>}
              </div>
            )}

            {forSale && (
              <div className="pdp-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={item.isOutOfStock}
                  onClick={() => addToCart(item)}
                >
                  <Icon name="cart-plus" /> Thêm vào giỏ
                </button>
                <button
                  type="button"
                  className="btn btn-gold"
                  disabled={item.isOutOfStock}
                  onClick={() => {
                    addToCart(item, false);
                    navigate('/checkout');
                  }}
                >
                  <Icon name="credit-card" /> Mua ngay
                </button>
              </div>
            )}

            {(item.description || item.sku || item.condition || specs.length > 0) && (
              <div className="pdp-details">
                {item.description && (
                  <details open>
                    <summary>
                      Mô tả sản phẩm <Icon name="chevron-down" />
                    </summary>
                    <p>{item.description}</p>
                  </details>
                )}
                {(item.condition || item.sku || specs.length > 0) && (
                  <details>
                    <summary>
                      Thông số kỹ thuật <Icon name="chevron-down" />
                    </summary>
                    <dl className="pdp-facts">
                      {item.condition && (
                        <div>
                          <dt>Tình trạng</dt>
                          <dd>{item.condition === 'used' ? 'Đã sử dụng' : 'Mới'}</dd>
                        </div>
                      )}
                      {item.sku && (
                        <div>
                          <dt>SKU</dt>
                          <dd>{item.sku}</dd>
                        </div>
                      )}
                      {specs.map(([name, value]) => (
                        <div key={name}>
                          <dt>{name}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </div>
            )}
          </div>
        </div>
        <ProductReviews key={key} productId={item.id} />
      </section>
      <RelatedProducts key={key} type={type} productId={item.id} categoryId={item.category_id} />
    </>
  );
}
