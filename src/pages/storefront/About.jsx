import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../../state/ShopContext';
import useRevealAnimations from '../../hooks/useRevealAnimations';
export default function About() {
  useRevealAnimations();
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const { toast } = useShop();
  useEffect(() => {
    const audio = audioRef.current;
    audio.volume = 0.5;
    audio.play().catch(() => {});
    return () => audio.pause();
  }, []);
  async function toggleMusic() {
    const audio = audioRef.current;
    if (!audio.paused) audio.pause();
    else
      try {
        await audio.play();
      } catch {
        toast('Không thể phát nhạc. Hãy thử lại.', 'warning');
      }
  }
  return (
    <>
      <div className="about-page-wrapper">
        <audio
          ref={audioRef}
          id="about-audio"
          loop
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          <source src="/Images/gojo.mp3" type="audio/mpeg" />
        </audio>

        <button
          id="toggle-about-music"
          className={`floating-music-btn ${playing ? 'playing' : ''}`}
          onClick={toggleMusic}
          title={playing ? 'Tắt nhạc' : 'Bật nhạc'}
        >
          {playing ? '🔊' : '🔇'}
        </button>

        <section className="about-hero">
          <div className="about-hero-content">
            <h1 className="hero-title">
              VYART
              <br />
              MÁY ẢNH
              <br />
              PHỤ KIỆN
            </h1>
            <p className="hero-subtitle">Từ chiếc máy đầu tiên đến bộ thiết bị bạn muốn nâng cấp.</p>
          </div>
        </section>

        <section className="about-slogan-section">
          <div data-aos="fade-up">
            <h2 className="slogan-title">Bắt đầu từ điều bạn muốn chụp</h2>
            <p className="slogan-desc">
              Một bộ máy để mang đi du lịch có thể khác bộ bạn dùng để chụp chân dung hoặc quay video.
              Tại VYART, bạn có thể xem máy ảnh, ống kính và phụ kiện theo nhu cầu và tầm giá của mình.
            </p>
          </div>
        </section>

        <section className="about-slogan-section about-featured-products" aria-label="Gợi ý chọn thiết bị">
          <div className="four-images-container">
            <div className="product-card" data-aos="fade-up" data-aos-delay="100">
              <div className="card-img-wrapper">
                <span className="sale-badge">Bắt đầu</span>
                <img
                  style={{ objectPosition: 'top' }}
                  loading="lazy"
                  decoding="async"
                  src="https://m.media-amazon.com/images/M/MV5BYjY4YTFhNDgtZWQ4ZS00YjE1LWI0OGQtOWEyNTg1ODcwYmIzXkEyXkFqcGc@._V1_.jpg"
                  alt=""
                />
              </div>
              <div className="card-info">
                <h4>Máy ảnh đầu tiên</h4>
                <p>Chọn thân máy và ống kính vừa ngân sách.</p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="200">
              <div className="card-img-wrapper">
                <span className="sale-badge">Du lịch</span>
                <img
                  src="https://m.gettywallpapers.com/wp-content/uploads/2023/10/Toji-Fushiguro-Phone-Wallpaper.jpg"
                  loading="lazy"
                  decoding="async"
                  alt=""
                />
              </div>
              <div className="card-info">
                <h4>Chụp khi đi xa</h4>
                <p>So sánh kích thước và trọng lượng trước khi chọn.</p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="300">
              <div className="card-img-wrapper">
                <span className="sale-badge">Chân dung</span>
                <img src="https://i.redd.it/05f413sku6ba1.jpg" alt="" loading="lazy" decoding="async" />
              </div>
              <div className="card-info">
                <h4>Chọn ống kính</h4>
                <p>Xem tiêu cự, khẩu độ và ngàm ống kính.</p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="400">
              <div className="card-img-wrapper">
                <span className="sale-badge">Quay phim</span>
                <img
                  src="https://media.tenor.com/5VlU6tJtQUMAAAAe/mei-mei-mei-mei-jjk.png"
                  loading="lazy"
                  decoding="async"
                  alt=""
                />
              </div>
              <div className="card-info">
                <h4>Máy ảnh để quay</h4>
                <p>Đối chiếu độ phân giải và tốc độ khung hình.</p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="500">
              <div className="card-img-wrapper">
                <span className="sale-badge">Nâng cấp</span>
                <img
                  style={{ objectPosition: 'top' }}
                  src="https://jjkdle.net/_next/image?url=%2Fimages%2Ftapone%2Fyuta-okkotsu.webp&w=1920&q=90"
                  loading="lazy"
                  decoding="async"
                  alt=""
                />
              </div>
              <div className="card-info">
                <h4>Phụ kiện cho bộ máy</h4>
                <p>Kiểm tra phụ kiện có phù hợp với thiết bị bạn đang dùng.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="about-split-section">
          <div className="split-text-box" data-aos="fade-right">
            <h2 className="split-title">Xem kỹ trước khi chọn</h2>
            <p className="split-desc">
              Lọc sản phẩm theo thương hiệu và tầm giá, rồi xem ảnh, tình trạng và thông số của từng mẫu.
              Bạn có thể đọc đánh giá ngay trên trang sản phẩm.
            </p>
            <Link className="split-btn" to="/products">
              Xem sản phẩm
            </Link>
          </div>
          <div className="split-image-box" data-aos="fade-left">
            <img
              src="https://images.unsplash.com/photo-1516724562728-afc824a36e84?q=80&w=1000&auto=format&fit=crop"
              loading="lazy"
              decoding="async"
              alt=""
            />
          </div>
        </section>

        <section className="about-split-section reverse">
          <div className="split-text-box" data-aos="fade-left">
            <h2 className="split-title">Trao đổi với VYART</h2>
            <p className="split-desc">
              Bạn đang phân vân giữa hai mẫu máy hoặc cần hỏi về đơn hàng? Gửi VYART tên mẫu máy
              bạn đang xem hoặc mã đơn để chúng tôi có thông tin hỗ trợ.
            </p>
            <Link className="split-btn" to="/#contact">
              Liên hệ VYART
            </Link>
          </div>
          <div className="split-image-box" data-aos="fade-right">
            <img
              src="https://images.unsplash.com/photo-1502920917128-1aa500764cbd?q=80&w=1000&auto=format&fit=crop"
              loading="lazy"
              decoding="async"
              alt=""
            />
          </div>
        </section>
      </div>
    </>
  );
}
