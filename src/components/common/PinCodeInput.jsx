import { useId, useState } from 'react';
import '../../styles/pin-code.css';

export default function PinCodeInput({
  label, value, onChange, length = 4, minLength = length, masked = true,
  required = true, autoComplete = 'off', className = '', ...inputProps
}) {
  const id = useId();
  const [position, setPosition] = useState(0);

  function highlightSelection(event) {
    setPosition(event.currentTarget.selectionStart ?? 0);
  }

  function selectDigit(event) {
    if (event.detail !== 1) return;
    const input = event.currentTarget;
    const { left, width } = input.getBoundingClientRect();
    const index = Math.max(0, Math.floor((event.clientX - left) / width * length));
    const start = Math.min(index, value.length);
    input.setSelectionRange(start, Math.min(start + 1, value.length));
    setPosition(start);
  }

  function pasteDigits(event) {
    event.preventDefault();
    const input = event.currentTarget;
    const digits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!digits) return;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    const next = digits.length === length
      ? digits
      : (value.slice(0, start) + digits + value.slice(end)).slice(0, length);
    onChange(next);
    const caret = digits.length === length ? length : Math.min(start + digits.length, next.length);
    setPosition(caret);
    requestAnimationFrame(() => {
      if (document.activeElement === input && input.value === next) input.setSelectionRange(caret, caret);
    });
  }

  return (
    <div className={`mfc-pin-field ${className}`}>
      <label className="mfc-pin-label" htmlFor={id}>{label}</label>
      <div className="mfc-pin-control" style={{ '--pin-length': length }}>
        <input
          {...inputProps}
          id={id}
          type={masked ? 'password' : 'text'}
          inputMode="numeric"
          autoComplete={autoComplete}
          spellCheck={false}
          required={required}
          maxLength={length}
          pattern={`[0-9]{${minLength},${length}}`}
          value={value}
          onChange={(event) => {
            onChange(event.target.value.replace(/\D/g, '').slice(0, length));
            highlightSelection(event);
          }}
          onFocus={highlightSelection}
          onSelect={highlightSelection}
          onClick={selectDigit}
          onPaste={pasteDigits}
        />
        <div className="mfc-pin-slots" aria-hidden="true">
          {Array.from({ length }, (_, index) => (
            <span className="mfc-pin-slot" key={index}
              data-active={index === Math.min(position, length - 1) || undefined}
              data-masked={masked && Boolean(value[index]) || undefined}>
              {!masked && value[index]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
