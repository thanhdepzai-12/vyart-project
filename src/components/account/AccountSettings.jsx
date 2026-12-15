import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import PasswordFields, { usePasswordValidation } from '../common/PasswordFields';
import { Field } from '../common/UI';

export default function AccountSettings() {
  const navigate = useNavigate();
  const { user, accept } = useAuth();
  const { toast } = useShop();
  const [busy, setBusy] = useState('');
  const [passwordErrors, setPasswordErrors] = useState(null);
  const submitting = useRef(false);
  const setupPassword = user.google_password_setup_available === true;
  const validation = usePasswordValidation(setupPassword);

  async function submit(event, section, update) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    if (section === 'password') {
      setPasswordErrors(null);
      if (!validation.validate(form)) return;
    }
    const fields = Object.fromEntries(new FormData(form));
    submitting.current = true;
    setBusy(section);
    try {
      await update(fields);
      toast('Đã lưu thay đổi.', 'success');
    } catch (error) {
      const field = section === 'password' && ['current_password', 'password', 'password_confirmation']
        .find((name) => error.errors?.[name]?.[0]);
      if (field) {
        setPasswordErrors(error.errors);
        form.elements.namedItem(field)?.focus();
      } else {
        toast(error.message, 'error');
      }
    } finally {
      submitting.current = false;
      setBusy('');
    }
  }

  return (
    <section className="checkout-grid" aria-label="Cài đặt tài khoản">
      <form
        className="mfc-form checkout-form-section"
        onSubmit={(event) =>
          submit(event, 'profile', async (fields) => {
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
        <button className="btn btn-gold" disabled={Boolean(busy)}>
          {busy === 'profile' ? 'Đang lưu hồ sơ…' : 'Lưu hồ sơ'}
        </button>
      </form>
      <form
        id="account-password"
        className="mfc-form checkout-form-section"
        onSubmit={(event) => {
          const form = event.currentTarget;
          void submit(event, 'password', async (fields) => {
            await authService.updatePassword(fields);
            form.reset();
            validation.clear();
            if (setupPassword) {
              accept({ ...user, google_password_setup_available: false });
              navigate('/', { replace: true });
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
            error={passwordErrors?.current_password?.[0]}
            onChange={() => setPasswordErrors(null)}
            required
          />
        )}
        <PasswordFields validation={validation} errors={passwordErrors} onEdit={() => setPasswordErrors(null)} />
        <button className="btn btn-outline" disabled={Boolean(busy)}>
          {busy === 'password' ? 'Đang lưu mật khẩu…' : 'Lưu mật khẩu'}
        </button>
      </form>
    </section>
  );
}
