import { useState } from 'react';
import { Field } from './UI';

function passwordErrors(form) {
  const password = form.elements.namedItem('password');
  const confirmation = form.elements.namedItem('password_confirmation');
  if (!password || !confirmation) return {};

  const errors = {};
  if (password.value && Array.from(password.value).length < 8) {
    errors.password = 'Mật khẩu cần ít nhất 8 ký tự.';
  } else if (new TextEncoder().encode(password.value).length > 72 || password.value.includes('\0')) {
    errors.password = 'Mật khẩu có ký tự không hợp lệ hoặc vượt 72 byte.';
  }
  if (confirmation.value && confirmation.value !== password.value) {
    errors.password_confirmation = 'Mật khẩu nhập lại chưa khớp.';
  }
  return errors;
}

export function usePasswordValidation(key) {
  const [feedback, setFeedback] = useState(null);
  const active = feedback?.key === key ? feedback : null;

  function review(form) {
    const errors = passwordErrors(form);
    setFeedback({ key, errors });
    return errors;
  }

  return {
    errors: active?.errors,
    onBlur(event) {
      if (event.currentTarget.value) review(event.currentTarget.form);
    },
    onChange(event) {
      if (active) review(event.currentTarget.form);
    },
    validate(form) {
      const errors = review(form);
      const firstInvalid = Object.keys(errors)[0];
      if (firstInvalid) form.elements.namedItem(firstInvalid)?.focus();
      return !firstInvalid;
    },
    clear() {
      setFeedback(null);
    },
  };
}

export default function PasswordFields({
  field: PasswordField = Field,
  passwordLabel = 'Mật khẩu mới',
  hint,
  errors,
  validation,
  onEdit,
}) {
  function handleChange(event) {
    validation.onChange(event);
    onEdit?.();
  }

  return (
    <>
      <PasswordField
        label={passwordLabel}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        hint={hint}
        error={validation.errors?.password || errors?.password?.[0]}
        onChange={handleChange}
        required
      />
      <PasswordField
        label="Nhập lại mật khẩu"
        name="password_confirmation"
        type="password"
        autoComplete="new-password"
        error={validation.errors?.password_confirmation || errors?.password_confirmation?.[0]}
        onBlur={validation.onBlur}
        onChange={handleChange}
        required
      />
    </>
  );
}
