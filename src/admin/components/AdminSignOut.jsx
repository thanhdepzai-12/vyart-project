import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/common/UI';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import { ConfirmAction } from './AdminSharedUI';

export default function AdminSignOut() {
  const [confirming, setConfirming] = useState(false);
  const { logout } = useAuth();
  const { toast } = useShop();
  const navigate = useNavigate();

  return (
    <>
      <button
        className="dash-sidebar-link logout"
        type="button"
        onClick={() => setConfirming(true)}
      >
        <Icon name="right-from-bracket" />
        Đăng xuất
      </button>
      {confirming && (
        <ConfirmAction
          title="Xác nhận đăng xuất"
          question="Bạn có muốn đăng xuất không?"
          note="Bạn sẽ cần đăng nhập lại để vào trang quản trị."
          icon="right-from-bracket"
          confirmLabel="Đăng xuất"
          pendingLabel="Đang đăng xuất..."
          action={async () => {
            try {
              await logout(() => navigate('/', { replace: true }));
              toast('Đã đăng xuất!', 'success');
            } catch {
              toast('Không thể đăng xuất.', 'error');
              return false;
            }
          }}
          close={() => setConfirming(false)}
        />
      )}
    </>
  );
}
