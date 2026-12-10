import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../state/ShopContext';
import useRevealAnimations from '../hooks/useRevealAnimations';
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
              PRECISION.
              <br />
              STABILITY.
              <br />
              VISION.
            </h1>
            <p className="hero-subtitle">Nâng Tầm Tác Phẩm Cùng M+FCam</p>
          </div>
        </section>

        <section className="about-slogan-section">
          <div data-aos="fade-up">
            <h2 className="slogan-title">DESIGNED TO DISRUPT</h2>
            <p className="slogan-desc">
              Không chỉ là máy ảnh. Đó là sự tinh xảo trong từng chi tiết, thiết kế dành riêng cho
              những người đam mê sự hoàn hảo. M+FCam phá vỡ mọi quy chuẩn, tái định nghĩa lại sự
              đẳng cấp trong thế giới nhiếp ảnh nghệ thuật.
            </p>
          </div>
        </section>

        <section className="about-slogan-section about-featured-products">
          <div className="four-images-container">
            <div className="product-card" data-aos="fade-up" data-aos-delay="100">
              <div className="card-img-wrapper">
                <span className="sale-badge">SSS+</span>
                <img
                  style={{ objectPosition: 'top' }}
                  loading="lazy"
                  decoding="async"
                  src="https://m.media-amazon.com/images/M/MV5BYjY4YTFhNDgtZWQ4ZS00YjE1LWI0OGQtOWEyNTg1ODcwYmIzXkEyXkFqcGc@._V1_.jpg"
                  alt="Nguyễn Tiến Thành"
                />
              </div>
              <div className="card-info">
                <h4>NGUYỄN TIẾN THÀNH</h4>
                <p>
                  <span className="old-price">45,000,000đ</span>{' '}
                  <span className="new-price">TRUY NÃ: 1.670.000.000</span>
                </p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="200">
              <div className="card-img-wrapper">
                <span className="sale-badge">SS+</span>
                <img
                  src="https://m.gettywallpapers.com/wp-content/uploads/2023/10/Toji-Fushiguro-Phone-Wallpaper.jpg"
                  loading="lazy"
                  decoding="async"
                  alt="Camera 2"
                />
              </div>
              <div className="card-info">
                <h4>TRẦN MẠNH HIẾU</h4>
                <p>
                  <span className="old-price">12,000,000đ</span>{' '}
                  <span className="new-price">TRUY NÃ: 1.360.000.000</span>
                </p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="300">
              <div className="card-img-wrapper">
                <span className="sale-badge">D+</span>
                <img src="https://i.redd.it/05f413sku6ba1.jpg" alt="Camera 3" loading="lazy" decoding="async" />
              </div>
              <div className="card-info">
                <h4>NGUYỄN HÀ TUẤN NGHĨA</h4>
                <p>
                  <span className="old-price">12,000,000đ</span>{' '}
                  <span className="new-price">TRUY NÃ: 1.250.000.000</span>
                </p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="400">
              <div className="card-img-wrapper">
                <span className="sale-badge">S+</span>
                <img
                  src="https://media.tenor.com/5VlU6tJtQUMAAAAe/mei-mei-mei-mei-jjk.png"
                  loading="lazy"
                  decoding="async"
                  alt="Camera 4"
                />
              </div>
              <div className="card-info">
                <h4>KIM THU PHƯƠNG</h4>
                <p>
                  <span className="old-price">12,000,000đ</span>{' '}
                  <span className="new-price">TRUY NÃ: 1.690.000.000</span>
                </p>
              </div>
            </div>

            <div className="product-card" data-aos="fade-up" data-aos-delay="500">
              <div className="card-img-wrapper">
                <span className="sale-badge">SS+</span>
                <img
                  style={{ objectPosition: 'top' }}
                  src="https://jjkdle.net/_next/image?url=%2Fimages%2Ftapone%2Fyuta-okkotsu.webp&w=1920&q=90"
                  loading="lazy"
                  decoding="async"
                  alt="Nguyễn Thế Tủ"
                />
              </div>
              <div className="card-info">
                <h4>NGUYỄN THẾ TỦ</h4>
                <p>
                  <span className="old-price">18,000,000đ</span>{' '}
                  <span className="new-price">TRUY NÃ: 1.580.000.000</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="about-split-section">
          <div className="split-text-box" data-aos="fade-right">
            <h2 className="split-title">Our Mission</h2>
            <p className="split-desc">
              Cung cấp những thiết bị nhiếp ảnh sở hữu công nghệ tiên tiến nhất, được bao bọc trong
              một thiết kế Dark Gold sang trọng mang tính biểu tượng. Chúng tôi trang bị cho bạn
              công cụ để biến những tầm nhìn táo bạo nhất thành hiện thực.
            </p>
            <Link className="split-btn" to="/products">
              Khám phá ngay
            </Link>
          </div>
          <div className="split-image-box" data-aos="fade-left">
            <img
              src="https://images.unsplash.com/photo-1516724562728-afc824a36e84?q=80&w=1000&auto=format&fit=crop"
              loading="lazy"
              decoding="async"
              alt="Our Mission - Camera Gear"
            />
          </div>
        </section>

        <section className="about-split-section reverse">
          <div className="split-text-box" data-aos="fade-left">
            <h2 className="split-title">Our Vision</h2>
            <p className="split-desc">
              Trở thành biểu tượng của sự uy tín và niềm đam mê vô tận đối với nhiếp ảnh. M+FCam
              không chỉ bán thiết bị, chúng tôi kiến tạo một cộng đồng những nhà sáng tạo tinh hoa,
              nơi nghệ thuật và công nghệ giao thoa đỉnh cao.
            </p>
            <Link className="split-btn" to="/#contact">
              Tìm hiểu thêm
            </Link>
          </div>
          <div className="split-image-box" data-aos="fade-right">
            <img
              src="https://images.unsplash.com/photo-1502920917128-1aa500764cbd?q=80&w=1000&auto=format&fit=crop"
              loading="lazy"
              decoding="async"
              alt="Our Vision - Photographer"
            />
          </div>
        </section>
      </div>
    </>
  );
}
