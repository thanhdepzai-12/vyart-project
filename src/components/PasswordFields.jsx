import { Field } from './UI';

export default function PasswordFields({
  field: PasswordField = Field,
  passwordLabel = 'Mật khẩu mới',
  hint,
  errors,
}) {
  return (
    <>
      <PasswordField
        label={passwordLabel}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        hint={hint}
        error={errors?.password?.[0]}
        required
      />
      <PasswordField
        label="Nhập lại mật khẩu"
        name="password_confirmation"
        type="password"
        autoComplete="new-password"
        minLength={8}
        error={errors?.password_confirmation?.[0]}
        required
      />
    </>
  );
}
