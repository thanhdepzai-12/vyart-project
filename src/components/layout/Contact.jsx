import { useState } from 'react';
import { sendContact } from '../../services/integrations';
import { useShop } from '../../state/ShopContext';
export default function Contact() {
  const [busy, setBusy] = useState(false);
  const { toast } = useShop();
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    try {
      await sendContact(form);
      toast('Đã gửi tin nhắn cho VYART.', 'success');
      form.reset();
    } catch (error) {
      toast(error.message || 'Không thể gửi tin nhắn. Vui lòng thử lại.', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section className="contact-section" id="contact" style={{ overflow: 'hidden' }}>
        <div className="container">
          <div className="contact-wrapper">
            <div className="contact-sidebar" data-aos="fade-right">
              <div className="contact-info-box">
                <h2 className="section-title">Liên hệ VYART</h2>
                <p className="section-desc">
                  Gửi câu hỏi về thiết bị hoặc đơn hàng để VYART hỗ trợ bạn.
                </p>
              </div>
              <div className="contact-map">
                <div className="focus-corner top-right"></div>
                <div className="focus-corner bottom-left"></div>
                <iframe
                  src="https://maps.google.com/maps?q=Hanoi&t=&z=13&ie=UTF8&iwloc=&output=embed"
                  width="100%"
                  height="250"
                  style={{ border: '0' }}
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="Bản đồ khu vực Hà Nội"
                ></iframe>
              </div>
            </div>

            <div className="contact-form-container" data-aos="fade-left">
              <div className="focus-corner top-left"></div>
              <div className="focus-corner bottom-right"></div>
              <form onSubmit={submit} id="contact-form" className="mfc-form">
                <div className="input-group">
                  <label htmlFor="contact-name">Họ và tên</label>
                  <input
                    id="contact-name"
                    type="text"
                    name="from_name"
                    placeholder="Nhập họ và tên"
                    required
                  />
                </div>

                <div className="contact-inline-row">
                  <div className="input-group">
                    <label htmlFor="contact-email">Email</label>
                    <input
                      id="contact-email"
                      type="email"
                      name="reply_to"
                      placeholder="example@gmail.com"
                      required
                    />
                  </div>
                  <div className="input-group">
                    <label htmlFor="contact-phone">Số điện thoại</label>
                    <input
                      id="contact-phone"
                      type="tel"
                      name="phone_number"
                      placeholder="0912 345 678"
                      pattern="[0-9\s+()-]{9,20}"
                      title="Nhập số điện thoại gồm 9 đến 20 ký tự số"
                      required
                    />
                  </div>
                </div>

                <div className="input-group">
                  <label htmlFor="contact-subject">Chủ đề</label>
                  <select id="contact-subject" name="subject">
                    <option value="Hỗ trợ kỹ thuật">Hỗ trợ kỹ thuật</option>
                    <option value="Hợp tác kinh doanh">Hợp tác kinh doanh</option>
                    <option value="Thắc mắc đơn hàng">Thắc mắc đơn hàng</option>
                  </select>
                </div>

                <div className="input-group">
                  <label htmlFor="contact-message">Nội dung tin nhắn</label>
                  <textarea
                    id="contact-message"
                    rows="5"
                    name="message"
                    placeholder="Nhập câu hỏi hoặc nội dung cần hỗ trợ"
                    required
                  ></textarea>
                </div>

                <button
                  disabled={busy}
                  type="submit"
                  className="submit-btn"
                  id="contact-submit-btn"
                >
                  <span>{busy ? 'Đang gửi…' : 'Gửi tin nhắn'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
