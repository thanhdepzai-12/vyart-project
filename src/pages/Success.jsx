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
            ĐẶT HÀNG THÀNH CÔNG!
          </h1>
          <p style={{ color: '#ccc', fontSize: '1.1rem', lineHeight: '1.6', marginBottom: '40px' }}>
            Cảm ơn bạn đã tin tưởng và mua sắm tại <strong>M+FCam</strong>.<br />
            Đơn hàng của bạn đã được ghi nhận vào hệ thống. Chúng tôi sẽ sớm liên hệ để xác nhận và
            giao hàng cho bạn trong thời gian sớm nhất!
          </p>
          <Link to="/" className="btn btn-gold">
            TRỞ VỀ TRANG CHỦ
          </Link>
        </div>
      </div>
    </>
  );
}
