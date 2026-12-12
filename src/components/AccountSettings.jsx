import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import { useAuth } from '../state/AuthContext';
import { useShop } from '../state/ShopContext';
import PasswordFields from './PasswordFields';
import { Field } from './UI';

export default function AccountSettings() {
  const { user, accept } = useAuth();
  const { toast } = useShop();
  const [busy, setBusy] = useState(false);
  const { state } = useLocation();
  const navigate = useNavigate();
  const setupPassword = user.google_password_setup_available === true;

  async function submit(event, update) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      await update(fields);
      toast('Đã lưu thay đổi.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="checkout-grid" aria-label="Cài đặt tài khoản">
      <form
        className="mfc-form checkout-form-section"
        onSubmit={(event) =>
          submit(event, async (fields) => {
            const { data } = await authService.updateProfile(fields);
            accept(data);
          })
        }
      >
        <h2 className="checkout-form-title">Hồ sơ</h2>
        <Field
          label="Họ và tên"
          name="name"
          defaultValue={user.name}
          autoComplete="name"
          required
        />
        <button className="btn btn-gold" disabled={busy}>
          Lưu hồ sơ
        </button>
      </form>
      <form
        id="account-password"
        className="mfc-form checkout-form-section"
        onSubmit={(event) => {
          const form = event.currentTarget;
          void submit(event, async (fields) => {
            await authService.updatePassword(fields);
            form.reset();
            if (setupPassword) {
              accept({ ...user, google_password_setup_available: false });
              if (state?.returnAfterPassword) navigate(state.returnAfterPassword, { replace: true });
            }
          });
        }}
      >
        <h2 className="checkout-form-title">{setupPassword ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}</h2>
        {setupPassword ? (
          <p className="muted-text">Đặt mật khẩu từ 8 ký tự để có thể đăng nhập bằng email.</p>
        ) : (
          <Field
            label="Mật khẩu hiện tại"
            name="current_password"
            type="password"
            autoComplete="current-password"
            required
          />
        )}
        <PasswordFields />
        <button className="btn btn-outline" disabled={busy}>
          Lưu mật khẩu
        </button>
      </form>
    </section>
  );
}
