import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../../services/authService';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import PasswordFields, { usePasswordValidation } from '../../components/common/PasswordFields';
import PinCodeInput from '../../components/common/PinCodeInput';
import { Field, Icon } from '../../components/common/UI';
import { r2AssetUrl } from '../../utils/assets';
import '../../styles/auth.css';

const googleReturnKey = 'myfcam-oauth-return';
const safePath = (path) =>
  typeof path === 'string' &&
  path.startsWith('/') &&
  !path.startsWith('//') &&
  !path.includes('\\');

function homeFor(role) {
  return role === 'admin' ? '/admin' : '/';
}

const content = {
  login: {
    title: 'Đăng nhập',
    description: 'Theo dõi đơn hàng và xem lại ảnh Photo Booth của bạn.',
    action: 'Đăng nhập',
  },
  register: {
    title: 'Tạo tài khoản',
    description: 'Tạo tài khoản để đặt hàng và lưu ảnh Photo Booth.',
    action: 'Đăng ký',
  },
  forgot: {
    title: 'Quên mật khẩu',
    description: 'Nhập email bạn đã dùng để đăng ký VYART.',
    action: 'Gửi mã xác minh',
  },
  verify: {
    title: 'Nhập mã xác minh',
    action: 'Xác minh mã',
  },
  reset: {
    title: 'Đặt lại mật khẩu',
    description: 'Chọn mật khẩu mới có ít nhất 8 ký tự.',
    action: 'Lưu mật khẩu',
  },
};
const formFields = {
  login: ['email', 'password'],
  register: ['name', 'email', 'password', 'password_confirmation'],
  forgot: ['email'],
  verify: ['code'],
  reset: ['email', 'password', 'password_confirmation'],
};

function AuthField({ error, hint, type = 'text', ...props }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const passwordLabel =
    props.name === 'password_confirmation' ? 'mật khẩu xác nhận' : props.label.toLowerCase();
  const toggleLabel = `${visible ? 'Ẩn' : 'Hiện'} ${passwordLabel}`;

  return (
    <div className="auth-field">
      <div className={isPassword ? 'auth-password' : undefined}>
        <Field
          {...props}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? id : undefined}
        />
        {isPassword && (
          <button
            className="auth-password-toggle"
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={() => setVisible((value) => !value)}
          >
            <Icon name={visible ? 'eye-slash' : 'eye'} />
          </button>
        )}
      </div>
      {(error || hint) && (
        <p
          id={id}
          className={error ? 'auth-field-error' : 'auth-field-hint'}
          role={error ? 'alert' : undefined}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

export default function Login() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [recovery, setRecovery] = useState(null);
  const [code, setCode] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const activeRecovery = recovery?.location === location.key ? recovery : null;
  const isRegister = location.pathname.replace(/\/$/, '').toLowerCase() === '/register';
  const token = isRegister ? null : activeRecovery?.token || params.get('reset');
  const oauth = isRegister ? null : params.get('oauth');
  const mode = isRegister
    ? 'register'
    : token
      ? 'reset'
      : params.get('mode') === 'forgot'
        ? activeRecovery
          ? 'verify'
          : 'forgot'
        : 'login';
  const accountForm = mode === 'login' || mode === 'register';
  const { title, description, action } = content[mode];
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const validatingPassword = mode === 'register' || mode === 'reset';
  const validation = usePasswordValidation(`${location.key}:${mode}`);
  const submitting = useRef(false);
  const heading = useRef(null);
  const previousMode = useRef(mode);
  const { accept, loading, user } = useAuth();
  const { toast } = useShop();
  const error = failure?.location === location.key ? failure.error : null;
  const errors = error?.errors || {};
  const formError = formFields[mode].some((field) => errors[field]?.[0])
    ? null
    : errors.token?.[0] || error?.message;

  useEffect(() => {
    if (previousMode.current !== mode) {
      previousMode.current = mode;
      if (mode !== 'verify') heading.current?.focus({ preventScroll: true });
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== 'verify' || !activeRecovery?.resendAt) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((activeRecovery.resendAt - Date.now()) / 1000));
      setResendSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeRecovery?.resendAt, mode]);

  useEffect(() => {
    if (!oauth || loading) return;
    const from = sessionStorage.getItem(googleReturnKey);
    sessionStorage.removeItem(googleReturnKey);
    if (oauth === 'success' && user) {
      if (user.google_password_setup_available) {
        navigate('/profile?tab=account#account-password', { replace: true });
        return;
      }
      navigate(safePath(from) ? from : '/', { replace: true });
      return;
    }
    const messages = {
      unavailable: 'Đăng nhập bằng Google hiện chưa khả dụng.',
      email_in_use: 'Email này đã có tài khoản. Vui lòng đăng nhập bằng mật khẩu.',
    };
    toast(messages[oauth] || 'Không thể đăng nhập bằng Google. Vui lòng thử lại.', 'error');
    navigate('/login', { replace: true, state: safePath(from) ? { from } : null });
  }, [loading, navigate, oauth, toast, user]);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    setFailure(null);
    if (validatingPassword && !validation.validate(form)) return;
    const body = Object.fromEntries(new FormData(form));
    submitting.current = true;
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await sendCode(body.email.trim().toLowerCase());
      } else if (mode === 'verify') {
        const { data } = await authService.verifyPasswordResetCode({
          email: activeRecovery.email,
          code,
        });
        setRecovery({ ...activeRecovery, token: data.token });
        setCode('');
      } else if (mode === 'reset') {
        const email = activeRecovery?.email || body.email;
        await authService.resetPassword({ ...body, email, token });
        if (user?.email?.toLowerCase() === email.trim().toLowerCase()) accept(null);
        setRecovery(null);
        toast('Đã đổi mật khẩu. Bạn có thể đăng nhập.', 'success');
        navigate('/login', { replace: true, state: location.state });
      } else {
        const { data } = await authService[mode](body);
        accept(data);
        const from = location.state?.from;
        navigate(safePath(from) ? from : homeFor(data.role), { replace: true });
      }
    } catch (error) {
      setFailure({ location: location.key, error });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function sendCode(email, resent = false) {
    await authService.forgotPassword({ email });
    setCode('');
    setResendSeconds(60);
    setRecovery({ location: location.key, email, resendAt: Date.now() + 60000, resent });
  }

  async function resendCode() {
    if (submitting.current || resendSeconds > 0) return;
    submitting.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await sendCode(activeRecovery.email, true);
    } catch (error) {
      setFailure({ location: location.key, error });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function skipWhileBusy(event) {
    if (busy) event.preventDefault();
  }

  function continueWithGoogle() {
    if (safePath(location.state?.from)) {
      sessionStorage.setItem(googleReturnKey, location.state.from);
    } else {
      sessionStorage.removeItem(googleReturnKey);
    }
    window.location.assign(authService.googleUrl());
  }

  return (
    <section
      className="container auth-page"
      aria-labelledby="auth-title"
      data-mode={mode}
      data-recovery={!accountForm || undefined}
    >
      <div className="auth-card" data-enter>
        <div className="auth-panel" data-recovery={accountForm ? undefined : ''}>
          <div className="auth-panel-content">
            {accountForm ? (
              <nav className="auth-switch" aria-label="Tài khoản">
                {[
                  ['/login', 'login', 'Đăng nhập'],
                  ['/register', 'register', 'Đăng ký'],
                ].map(([to, value, label]) => (
                  <Link
                    key={to}
                    to={to}
                    state={location.state}
                    aria-current={mode === value ? 'page' : undefined}
                    aria-disabled={busy || undefined}
                    onClick={skipWhileBusy}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
            ) : (
              <Link
                className="auth-back"
                to="/login"
                state={location.state}
                replace={mode === 'reset'}
                aria-disabled={busy || undefined}
                onClick={skipWhileBusy}
              >
                <Icon name="arrow-left" /> Quay lại đăng nhập
              </Link>
            )}

            <div className="auth-heading">
              {!accountForm && (
                <span className="auth-recovery-icon">
                  <Icon name={mode === 'verify' ? 'envelope' : 'lock'} />
                </span>
              )}
              <h1 id="auth-title" className="auth-title" ref={heading} tabIndex={-1}>
                {title}
              </h1>
              {mode === 'verify' ? (
                <p>
                  Nếu <strong>{activeRecovery.email}</strong> đã đăng ký, bạn sẽ nhận được mã 6 số.
                </p>
              ) : (
                <p>{description}</p>
              )}
            </div>

            <form key={mode} onSubmit={submit} className="auth-form">
              <fieldset disabled={busy}>
                {mode === 'register' && (
                  <AuthField
                    label="Họ và tên"
                    name="name"
                    autoComplete="name"
                    maxLength={255}
                    error={errors.name?.[0]}
                    required
                  />
                )}
                {(accountForm || mode === 'forgot' || (mode === 'reset' && !activeRecovery)) && (
                  <AuthField
                    label="Email"
                    name="email"
                    type="email"
                    defaultValue={params.get('email') || ''}
                    autoComplete={mode === 'login' ? 'username' : 'email'}
                    error={errors.email?.[0]}
                    required
                  />
                )}
                {mode === 'verify' && (
                  <>
                    <PinCodeInput
                      label="Mã xác minh 6 số"
                      className="auth-code"
                      name="code"
                      length={6}
                      masked={false}
                      autoComplete="one-time-code"
                      autoFocus
                      disabled={busy}
                      value={code}
                      onChange={(value) => {
                        setCode(value);
                        setFailure(null);
                      }}
                      aria-invalid={errors.code?.[0] ? true : undefined}
                      aria-describedby={errors.code?.[0] ? 'auth-code-error' : undefined}
                    />
                    {errors.code?.[0] && (
                      <p id="auth-code-error" className="auth-field-error" role="alert">
                        {errors.code[0]}
                      </p>
                    )}
                  </>
                )}
                {mode === 'login' && (
                  <div>
                    <AuthField
                      label="Mật khẩu"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      error={errors.password?.[0]}
                      required
                    />
                    <Link
                      className="auth-forgot"
                      to="/login?mode=forgot"
                      state={location.state}
                      aria-disabled={busy || undefined}
                      onClick={skipWhileBusy}
                    >
                      Quên mật khẩu?
                    </Link>
                  </div>
                )}
                {validatingPassword && (
                  <PasswordFields
                    field={AuthField}
                    passwordLabel={mode === 'register' ? 'Mật khẩu' : 'Mật khẩu mới'}
                    hint={mode === 'register' ? 'Ít nhất 8 ký tự.' : undefined}
                    errors={errors}
                    validation={validation}
                    onEdit={() => {
                      if (errors.password || errors.password_confirmation) {
                        const { password, password_confirmation, ...remainingErrors } = errors;
                        setFailure(Object.keys(remainingErrors).length
                          ? { location: location.key, error: { ...error, errors: remainingErrors } }
                          : null);
                      }
                    }}
                  />
                )}
                {formError && (
                  <p className="auth-form-error" role="alert">
                    <Icon name="circle-exclamation" /> {formError}
                  </p>
                )}
                <button
                  className="btn btn-gold auth-submit"
                  type="submit"
                  disabled={mode === 'verify' && code.length !== 6}
                >
                  {busy ? 'Đang xử lý…' : action}
                </button>
              </fieldset>
            </form>

            {mode === 'verify' && (
              <div className="auth-code-actions">
                {activeRecovery.resent && (
                  <p role="status">Nếu email đã đăng ký, mã mới sẽ được gửi đến bạn.</p>
                )}
                <button type="button" disabled={busy || resendSeconds > 0} onClick={resendCode}>
                  {resendSeconds > 0 ? `Gửi lại mã sau ${resendSeconds}s` : 'Gửi lại mã'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRecovery(null);
                    setFailure(null);
                  }}
                >
                  Đổi email
                </button>
              </div>
            )}
            {mode === 'reset' && errors.token?.[0] && (
              <div className="auth-code-actions">
                <Link to="/login?mode=forgot" state={location.state} replace>
                  Yêu cầu mã mới
                </Link>
              </div>
            )}

            {accountForm && (
              <>
                <div className="auth-divider">Hoặc</div>
                <button
                  className="btn auth-google"
                  type="button"
                  disabled={busy}
                  onClick={continueWithGoogle}
                >
                  <img src="/Images/google-signin.svg" width="18" height="18" alt="" />
                  Tiếp tục với Google
                </button>
              </>
            )}
          </div>
        </div>
        {accountForm && (
          <div className="auth-visual" aria-hidden="true">
            <div className="auth-viewfinder">
              <span className="auth-corner auth-corner-top-left" />
              <span className="auth-corner auth-corner-top-right" />
              <span className="auth-corner auth-corner-bottom-left" />
              <span className="auth-corner auth-corner-bottom-right" />
              <img
                className="auth-camera"
                src={r2AssetUrl('optimized/main-camera.webp')}
                width="900"
                height="620"
                alt=""
                decoding="async"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
