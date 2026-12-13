const page = document.querySelector('[data-photo-share]');
const photo = document.getElementById('guest-photo');
const save = document.getElementById('save-photo');
const status = document.getElementById('photo-status');
let file = null;
let previewUrl = null;

save.setAttribute('aria-disabled', 'true');
status.textContent = 'Đang tải ảnh…';

async function preparePhoto() {
  try {
    const response = await fetch(page.dataset.imageUrl, { cache: 'no-store' });
    const mime = response.headers.get('Content-Type')?.split(';')[0];
    if (!response.ok || !['image/png', 'image/jpeg'].includes(mime)) throw new Error('Image unavailable.');

    const blob = await response.blob();
    file = new File([blob], page.dataset.filename, { type: mime });
    previewUrl = URL.createObjectURL(blob);
    photo.src = previewUrl;
    photo.hidden = false;
    save.removeAttribute('aria-disabled');
    status.textContent = supportsFileShare()
      ? 'Trong bảng chia sẻ, chọn Lưu hình ảnh. Bạn cũng có thể nhấn giữ ảnh để lưu.'
      : 'Bạn cũng có thể nhấn giữ ảnh để lưu.';
  } catch {
    save.hidden = true;
    status.textContent = 'Ảnh chưa tải được hoặc mã QR đã hết hạn. Hãy tạo mã mới tại Photo Booth.';
  }
}

function supportsFileShare() {
  return file && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] });
}

save.addEventListener('click', (event) => {
  if (!file) {
    event.preventDefault();
    return;
  }
  if (!supportsFileShare()) return;

  event.preventDefault();
  navigator.share({ files: [file] }).catch((error) => {
    if (error.name === 'AbortError') return;
    status.textContent = 'Hãy nhấn giữ ảnh rồi chọn Lưu hình ảnh.';
  });
});

window.addEventListener('pagehide', (event) => {
  if (!event.persisted && previewUrl) URL.revokeObjectURL(previewUrl);
});

void preparePhoto();
