import { Link } from 'react-router-dom';
export default function Success() {
  return (
    <>
      <div className="container success-wrapper">
        <div className="success-card">
          <div className="success-icon">
            <i className="fa-regular fa-circle-check"></i>
          </div>
          <h1 className="mfc-silver-text" style={{ marginBottom: '15px', letterSpacing: '2px' }}>
            Đặt hàng thành công
          </h1>
          <p style={{ color: '#ccc', fontSize: '1.1rem', lineHeight: '1.6', marginBottom: '40px' }}>
            Cảm ơn bạn đã đặt hàng tại <strong>VYART</strong>.<br />
            Đơn đã được ghi nhận. Bạn có thể theo dõi tiến độ trong mục Lịch sử giao dịch của tài khoản.
          </p>
          <Link to="/" className="btn btn-gold">
            Về trang chủ
          </Link>
        </div>
      </div>
    </>
  );
}
