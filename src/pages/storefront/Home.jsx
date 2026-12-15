import { Link } from 'react-router-dom';
import Contact from '../../components/layout/Contact';
import CameraViewer from '../../components/storefront/CameraViewer';
import { FeaturedCameras, FeaturedAccessories } from '../../components/storefront/Catalog';
import { Icon } from '../../components/common/UI';
import useApiResource from '../../hooks/useApiResource';
import useRevealAnimations from '../../hooks/useRevealAnimations';
import { productsPath } from '../../services/commerceService';
import { r2AssetUrl } from '../../utils/assets';

const categories = [
  {
    id: 'cameras',
    title: 'Máy ảnh',
    description: 'Chọn chiếc máy đầu tiên hoặc tìm thân máy phù hợp để nâng cấp.',
    action: 'Xem máy ảnh',
    to: '/products',
  },
  {
    id: 'lenses',
    title: 'Ống kính & phụ kiện',
    description: 'Tìm ống kính cho góc chụp bạn thích và phụ kiện cho bộ máy đang dùng.',
    action: 'Xem ống kính và phụ kiện',
    to: '/products?tab=accessories',
  },
];

export default function Home() {
  useRevealAnimations();
  const cameraCatalog = useApiResource(
    productsPath({ type: 'products', mode: 'all', per_page: 1, fields: 'id' }),
    {
      watchCatalog: true,
      revalidateOnMount: true,
    },
  );
  const cameraCount = cameraCatalog.meta?.total;
  let cameraCountLabel = '—';
  if (Number.isSafeInteger(cameraCount) && cameraCount >= 0) {
    cameraCountLabel = cameraCount < 5 ? String(cameraCount) : `${Math.floor(cameraCount / 5) * 5}+`;
  }

  return (
    <>
      <section className="mfc-rock-hero" aria-labelledby="storefront-heading">
        <div className="mfc-rock-hero-bg" aria-hidden="true">
          <div className="mfc-rock-spotlight" />
          <picture className="mfc-rock-stage-frame">
            <source
              media="(max-width: 768px) and (max-aspect-ratio: 5/8)"
              srcSet={r2AssetUrl('optimized/hero-rock-mobile-tall.webp')}
            />
            <source
              media="(max-width: 1180px), (max-width: 1366px) and (pointer: coarse) and (hover: none)"
              srcSet={r2AssetUrl('optimized/hero-rock-mobile-compact.webp')}
            />
            <img
              className="mfc-rock-stage-img"
              src={r2AssetUrl('optimized/hero-rock-stage.webp?v=3')}
              alt=""
              fetchPriority="high"
            />
          </picture>
          <div className="mfc-rock-bottom-fade" />
        </div>

        <div className="container mfc-rock-hero-inner">
          <div className="mfc-rock-copy">
            <h1 id="storefront-heading">
              Chọn máy ảnh
              <br />
              hợp cách bạn chụp.
            </h1>
            <p>Khám phá máy ảnh, ống kính và phụ kiện cho chuyến đi, buổi chụp hoặc dự án video của bạn.</p>
            <Link to="/products" className="mfc-rock-cta">
              <span>Xem máy ảnh</span>
              <span className="mfc-rock-cta-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
        </div>
      </section>

      <section className="mfc-hero-highlights" aria-label="Điểm nổi bật của VYART">
        <div className="container">
          <div className="mfc-highlights-grid">
            <div className="mfc-highlight-col">
              <div className="mfc-highlight-value">100%</div>
              <div className="mfc-highlight-title">CHÍNH HÃNG</div>
              <p className="mfc-highlight-desc">Nguồn gốc minh bạch, kiểm định kỹ lưỡng.</p>
            </div>
            <div className="mfc-highlight-col">
              <div className="mfc-highlight-value" aria-busy={cameraCatalog.loading || undefined}>
                {cameraCountLabel}
              </div>
              <div className="mfc-highlight-title">DÒNG MÁY</div>
              <p className="mfc-highlight-desc">Đầy đủ body, ống kính và phụ kiện chuyên dụng.</p>
            </div>
          </div>
        </div>
      </section>

      <div className="brands-banner" data-aos-offset="50">
        <div className="brands-container">
          <img
            src={r2AssetUrl('optimized/brands.webp')}
            alt="Logo các thương hiệu máy ảnh"
            loading="lazy"
            decoding="async"
          />
        </div>
      </div>

      <div className="container" id="products">
        <section className="products" id="featured-cameras-grid">
          <FeaturedCameras />
        </section>

        <Link to="/products" className="see-more">
          Xem tất cả máy ảnh
        </Link>

        <section
          id="categories"
          className="home-categories"
          aria-labelledby="home-categories-title"
        >
          <div className="home-categories-header">
            <h2 id="home-categories-title" className="section-title">
              Danh mục sản phẩm
            </h2>
            <Link to="/products" className="home-categories-all">
              Xem tất cả
              <span className="btn btn-outline home-categories-all-icon" aria-hidden="true">
                <Icon name="arrow-right" />
              </span>
            </Link>
          </div>
          <ul className="home-categories-grid">
            {categories.map(({ id, title, description, action, to }) => (
              <li key={id}>
                <Link
                  to={to}
                  className="home-category-card"
                  aria-labelledby={`home-category-${id}-title`}
                  aria-describedby={`home-category-${id}-description`}
                >
                  <img
                    src={r2AssetUrl(`optimized/home-category-${id}.webp`)}
                    alt=""
                    width="960"
                    height="720"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="home-category-content">
                    <h3 id={`home-category-${id}-title`}>{title}</h3>
                    <p id={`home-category-${id}-description`}>{description}</p>
                    <div className="home-category-footer" aria-hidden="true">
                      <span>{action}</span>
                      <span className="btn btn-gold home-category-arrow">
                        <Icon name="arrow-right" />
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="model-3d-section" style={{ padding: '80px 0', overflow: 'hidden' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))',
              gap: '50px',
              alignItems: 'center',
            }}
          >
            <div data-aos="fade-right">
              <h2
                className="mfc-silver-text"
                style={{
                  fontSize: '2.5rem',
                  marginBottom: '20px',
                  letterSpacing: '2px',
                }}
              >
                Xem máy ảnh Canon ở chế độ 3D
              </h2>
              <p
                style={{
                  color: '#ccc',
                  fontSize: '1.1rem',
                  lineHeight: '1.8',
                  marginBottom: '30px',
                }}
              >
                Xoay và phóng to mô hình để xem thân máy, ống kính và các nút điều khiển từ nhiều góc.
              </p>
              <Link
                className="btn btn-gold"
                to="/products"
                style={{ padding: '15px 40px', fontSize: '1rem' }}
              >
                Xem máy ảnh
              </Link>
            </div>
            <div
              data-aos="fade-left"
              style={{
                position: 'relative',
                width: '100%',
                height: '450px',
                borderRadius: '16px',
                overflow: 'hidden',
              }}
            >
              <CameraViewer />
            </div>
          </div>
        </section>
      </div>

      <FeaturedAccessories />

      <Contact />
    </>
  );
}
