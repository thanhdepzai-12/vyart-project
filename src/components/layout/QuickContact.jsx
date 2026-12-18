import { Icon } from '../common/UI';
import facebookIcon from './contact-icons/facebook.svg';
import zaloIcon from './contact-icons/zalo.svg';
import './QuickContact.css';

const phoneNumber = '0977633084';

export default function QuickContact() {
  return (
    <nav className="quick-contact" aria-label="Liên hệ nhanh">
      <a
        className="quick-contact-link"
        href={`https://zalo.me/${phoneNumber}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Nhắn tin qua Zalo"
        title="Nhắn tin qua Zalo"
      >
        <img src={zaloIcon} alt="" width="24" height="24" />
      </a>
      <a
        className="quick-contact-link"
        href="https://www.facebook.com/?locale=vi_VN"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Mở Facebook"
        title="Mở Facebook"
      >
        <img src={facebookIcon} alt="" width="23" height="23" />
      </a>
      <a
        className="quick-contact-link quick-contact-phone"
        href={`tel:${phoneNumber}`}
        aria-label={`Gọi ${phoneNumber}`}
        title={`Gọi ${phoneNumber}`}
      >
        <Icon name="phone" />
      </a>
    </nav>
  );
}
