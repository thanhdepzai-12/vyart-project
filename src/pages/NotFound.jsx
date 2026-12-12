import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <>
      <div className="notfound-wrapper">
        <h1
          className="mfc-silver-text"
          style={{
            fontSize: '120px',
            fontWeight: '900',
            margin: '0',
            filter: 'drop-shadow(0 0 28px rgba(216, 224, 220, 0.32))',
            lineHeight: '1',
          }}
        >
          404
        </h1>
        <h2 style={{ color: '#fff', fontSize: '28px', marginTop: '10px', marginBottom: '15px' }}>
          Lạc đường rồi bạn ơi!
        </h2>
        <p
          style={{
            color: 'var(--text-muted)',
            fontSize: '16px',
            maxWidth: '450px',
            marginBottom: '40px',
            lineHeight: '1.6',
          }}
        >
          Trang bạn đang tìm kiếm có thể đã bị xóa, thay đổi tên hoặc tạm thời không thể truy cập.
        </p>
        <Link to="/" className="btn btn-gold">
          <i className="fa-solid fa-house"></i> VỀ TRANG CHỦ
        </Link>
      </div>
    </>
  );
}
