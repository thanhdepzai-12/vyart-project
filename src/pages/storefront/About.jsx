import { Link } from 'react-router-dom';
import useRevealAnimations from '../../hooks/useRevealAnimations';
import { r2AssetUrl } from '../../utils/assets';

const JOURNEY_CARDS = [
  {
    badge: 'Bắt đầu',
    title: 'Máy ảnh đầu tiên',
    description: 'Chọn thân máy gọn nhẹ và ống kính vừa ngân sách cho người mới.',
    image: r2AssetUrl('catalog/cameras/may-anh-canon-eos-r50.webp'),
    alt: 'Máy ảnh Canon EOS R50',
    to: '/products',
  },
  {
    badge: 'Du lịch',
    title: 'Chụp khi đi xa',
    description: 'So sánh kích thước và trọng lượng để mang theo gọn gàng cả ngày.',
    image: r2AssetUrl('catalog/cameras/may-anh-ricoh-gr-iv-hdf.webp'),
    alt: 'Máy ảnh du lịch nhỏ gọn Ricoh GR IV HDF',
    to: '/products',
  },
  {
    badge: 'Chân dung',
    title: 'Chọn ống kính',
    description: 'Đối chiếu tiêu cự, khẩu độ lớn và ngàm tương thích với thân máy.',
    image: r2AssetUrl('catalog/accessories/lens-may-anh-canon-rf85mm-f-2-macro-is-stm.webp'),
    alt: 'Ống kính chân dung Canon RF 85mm f/2',
    to: '/products?tab=accessories',
  },
  {
    badge: 'Quay phim',
    title: 'Máy ảnh để quay',
    description: 'Ưu tiên lấy nét nhanh, màu sắc ổn định và khung hình mượt mà.',
    image: r2AssetUrl('catalog/cameras/may-anh-sony-zv-e10-ii-zv-e10m2.webp'),
    alt: 'Máy ảnh quay video Sony ZV-E10 II',
    to: '/products',
  },
  {
    badge: 'Nâng cấp',
    title: 'Phụ kiện cho bộ máy',
    description: 'Hoàn thiện ánh sáng, nguồn pin và phụ kiện tương thích đúng đời máy.',
    image: r2AssetUrl('catalog/accessories/den-flash-chup-anh-khong-day-ulanzi-tt-01.webp'),
    alt: 'Đèn flash không dây Ulanzi TT-01',
    to: '/products?tab=accessories',
  },
];

const HIGHLIGHTS = [
  { value: '40+', label: 'Mẫu máy ảnh & phụ kiện chọn lọc' },
  { value: '100%', label: 'Thông số kỹ thuật rõ ràng, dễ so sánh' },
  { value: 'Photo Booth', label: 'Chụp ảnh trực tuyến & bản phần mềm Desktop' },
];

export default function About() {
  useRevealAnimations();

  return (
    <div className="about-page-wrapper">
      <section className="about-hero" aria-labelledby="about-hero-heading">
        <div className="about-hero-bg" aria-hidden="true">
          <img
            src={r2AssetUrl('optimized/hero-rock-stage.webp?v=3')}
            alt=""
            className="about-hero-img"
            fetchPriority="high"
          />
          <div className="about-hero-overlay" />
        </div>

        <div className="about-hero-content">
          <span className="about-eyebrow">VYART · Máy ảnh, Ống kính &amp; Photo Booth</span>
          <h1 id="about-hero-heading" className="hero-title">
            Thiết bị đúng nhu cầu,
            <br />
            trọn vẹn từng khung hình.
          </h1>
          <p className="hero-subtitle">
            Từ chiếc máy ảnh đầu tiên đến bộ thiết bị bạn muốn nâng cấp — VYART giúp bạn so sánh rõ thông số,
            chọn đúng ống kính và phụ kiện phù hợp.
          </p>
          <div className="about-hero-actions">
            <Link className="about-btn-primary" to="/products">
              Khám phá sản phẩm
            </Link>
            <Link className="about-btn-secondary" to="/photobooth">
              Thử Photo Booth
            </Link>
          </div>
        </div>
      </section>

      <section className="about-slogan-section">
        <div className="about-container" data-aos="fade-up">
          <span className="about-section-kicker">Định hướng tại VYART</span>
          <h2 className="slogan-title">Bắt đầu từ điều bạn muốn chụp</h2>
          <p className="slogan-desc">
            Một bộ máy để mang đi du lịch sẽ khác bộ bạn dùng để chụp chân dung hay quay video hằng ngày.
            Tại VYART, bạn có thể lọc máy ảnh, ống kính và phụ kiện theo đúng nhu cầu và tầm giá của mình.
          </p>

          <div className="about-metrics-strip">
            {HIGHLIGHTS.map((item) => (
              <div className="about-metric-item" key={item.value}>
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="about-featured-products" aria-label="Gợi ý chọn thiết bị">
        <div className="about-container">
          <div className="about-grid-header" data-aos="fade-up">
            <div>
              <span className="about-section-kicker">Lộ trình thiết bị</span>
              <h2 className="about-grid-title">Chọn nhanh theo phong cách chụp</h2>
            </div>
            <Link className="about-inline-link" to="/products">
              Xem toàn bộ cửa hàng →
            </Link>
          </div>

          <div className="four-images-container">
            {JOURNEY_CARDS.map((card, index) => (
              <Link
                key={card.title}
                to={card.to}
                className="product-card"
                data-aos="fade-up"
                data-aos-delay={String((index + 1) * 70)}
              >
                <div className="card-img-wrapper">
                  <span className="sale-badge">{card.badge}</span>
                  <img src={card.image} alt={card.alt} loading="lazy" decoding="async" />
                </div>
                <div className="card-info">
                  <h4>{card.title}</h4>
                  <p>{card.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="about-split-section">
        <div className="about-container about-split-grid">
          <div className="split-text-box" data-aos="fade-right">
            <span className="about-section-kicker">Minh bạch thông số</span>
            <h2 className="split-title">Xem kỹ trước khi chọn</h2>
            <p className="split-desc">
              Lọc sản phẩm theo thương hiệu, danh mục và tầm giá, sau đó xem chi tiết ảnh, tình trạng tồn kho
              và bảng thông số kỹ thuật của từng mẫu. Bạn cũng có thể đọc đánh giá thực tế ngay trên trang sản phẩm.
            </p>
            <Link className="split-btn" to="/products">
              Xem sản phẩm
            </Link>
          </div>
          <div className="split-image-box" data-aos="fade-left">
            <img
              src={r2AssetUrl('optimized/home-category-cameras.webp')}
              loading="lazy"
              decoding="async"
              alt="Bộ sưu tập máy ảnh tại VYART"
            />
          </div>
        </div>
      </section>

      <section className="about-split-section reverse">
        <div className="about-container about-split-grid">
          <div className="split-text-box" data-aos="fade-left">
            <span className="about-section-kicker">Tư vấn trực tiếp</span>
            <h2 className="split-title">Trao đổi với VYART</h2>
            <p className="split-desc">
              Bạn đang phân vân giữa hai mẫu máy, muốn kiểm tra ngàm ống kính hoặc cần hỗ trợ về đơn hàng
              và phần mềm Photo Booth? Hãy gửi tin nhắn để đội ngũ VYART phản hồi nhanh nhất.
            </p>
            <Link className="split-btn" to="/#contact">
              Liên hệ VYART
            </Link>
          </div>
          <div className="split-image-box" data-aos="fade-right">
            <img
              src={r2AssetUrl('optimized/home-category-lenses.webp')}
              loading="lazy"
              decoding="async"
              alt="Ống kính và phụ kiện máy ảnh tại VYART"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
