import { useEffect, useId, useRef, useState } from 'react';
import '../../styles/file-upload.css';

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const unit = bytes >= 1024 * 1024 ? 'MB' : 'KB';
  const size = bytes / (unit === 'MB' ? 1024 * 1024 : 1024);
  return `${size.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} ${unit}`;
}

function matchesType(file, accept) {
  const name = file.name.toLowerCase();
  return accept.split(',').some((type) => {
    if (type.startsWith('.')) return name.endsWith(type);
    if (type.endsWith('/*')) return file.type.startsWith(type.slice(0, -1));
    return file.type === type;
  });
}

function isImageFile(file) {
  if (!file) return false;
  if (typeof file.type === 'string' && file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(file.name || '');
}

export default function FileUpload({
  label,
  name,
  accept,
  formats,
  limitMb,
  disabled = false,
  required = false,
  allowRemove = true,
  icon = <i className="fa-solid fa-cloud-arrow-up" />,
  onSelect,
}) {
  const id = useId();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (
      !isImageFile(file) ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      setPreviewUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => {
      if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  useEffect(() => {
    const form = inputRef.current?.form;
    function reset() {
      setFile(null);
      setError('');
    }
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);

  function clear(message = '') {
    inputRef.current.value = '';
    setFile(null);
    setError(message);
    onSelect?.(null);
  }

  function select(files) {
    if (disabled || !files.length) return;
    if (files.length !== 1) return clear('Chỉ chọn một tệp trong mỗi lần tải lên.');
    const selected = files[0];
    if (!matchesType(selected, accept)) return clear(`Định dạng hỗ trợ: ${formats}.`);
    if (limitMb && selected.size > limitMb * 1024 * 1024) {
      return clear(`Tệp vượt quá ${limitMb} MB.`);
    }
    const input = inputRef.current;
    if (input.files !== files) input.files = files;
    setFile(selected);
    setError('');
    onSelect?.(selected);
  }

  return (
    <div className="mfc-file-upload">
      <label className="mfc-file-upload-label" htmlFor={id}>
        {label}
      </label>
      <div
        className={`mfc-file-upload-zone${dragging ? ' is-dragging' : ''}${error ? ' has-error' : ''}`}
        onDragOver={(event) => {
          if (!Array.from(event.dataTransfer.types).includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
          setDragging(!disabled);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          select(event.dataTransfer.files);
        }}
      >
        <span className="mfc-file-upload-trigger" aria-hidden="true">
          {icon}
          {file ? 'Chọn tệp khác' : 'Chọn tệp'}
        </span>
        <span className="mfc-file-upload-prompt" aria-hidden="true">
          Chọn hoặc kéo thả một tệp vào đây
        </span>
        <small id={`${id}-hint`}>
          {formats}
          {limitMb && ` · Tối đa ${limitMb} MB`}
        </small>
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="file"
          accept={accept}
          title=""
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
          onChange={(event) => {
            const files = event.currentTarget.files;
            if (files.length) select(files);
            else clear();
          }}
        />
      </div>
      {error && (
        <small className="mfc-file-upload-error" id={`${id}-error`} role="alert">
          {error}
        </small>
      )}
      {file && (
        <div className="mfc-file-upload-selection">
          <span
            className={`mfc-file-upload-badge${previewUrl ? ' has-preview' : ''}`}
            aria-hidden={!previewUrl || undefined}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Xem trước ${file.name}`}
                className="mfc-file-upload-thumb"
                onError={() => setPreviewUrl(null)}
              />
            ) : (
              icon
            )}
          </span>
          <div role="status">
            <strong>{file.name}</strong>
            <small>{formatSize(file.size)} · Đã chọn</small>
          </div>
          {allowRemove && (
            <button
              type="button"
              className="mfc-file-upload-remove"
              aria-label="Bỏ tệp đã chọn"
              disabled={disabled}
              onClick={() => {
                clear();
                inputRef.current.focus();
              }}
            >
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
