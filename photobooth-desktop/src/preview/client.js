const machineKey = 'myfcam-booth-preview-device';
const shiftKey = 'myfcam-booth-preview-shift-';
const desktop = typeof window !== 'undefined' ? window.kioskApi : undefined;
const workspace = new URLSearchParams(window.location.search).get('workspace');
const shiftStorageKey = shiftKey + (workspace ? workspace + '-' : '');
const configuredStorefront = import.meta.env.VITE_BOOTH_STOREFRONT_URL;
let desktopConnection = null;

export const isDesktopKiosk = Boolean(desktop);
export const boothBasePath = import.meta.env.MODE === 'booth-preview' ? import.meta.env.BASE_URL.replace(/\/$/, '') : '';

export function boothPage(path) {
  const url = new URL(path, window.location.origin);
  if (workspace) url.searchParams.set('workspace', workspace);
  return boothBasePath + url.pathname + url.search;
}

export const boothProfile = (configuredStorefront || '') + '/profile?tab=software';

function desktopResult(result) {
  if (!result.ok) throw Object.assign(new Error(result.message), { status: result.status });
  return result.data;
}

export async function readDesktopConnection() {
  desktopConnection = desktopResult(await desktop.status());
  return desktopConnection;
}

export async function authorizeMachine(accessToken) {
  if (!desktop) return call('authorize-machine', { accessToken });
  const result = desktopResult(await desktop.authorize(accessToken));
  desktopConnection = { origin: result.origin, paired: false };
  return result;
}

export function boothAssetUrl(url) {
  return desktopConnection?.origin && url?.startsWith('/') ? new URL(url, desktopConnection.origin).href : url;
}

export async function desktopFrameBlob(url) {
  if (!desktopConnection?.origin || !/^https?:/i.test(url)) return null;
  const source = new URL(url);
  if (source.origin !== desktopConnection.origin) return null;
  return mediaBlob(source.pathname + source.search);
}

export function readShift(role) {
  try {
    return JSON.parse(sessionStorage.getItem(shiftStorageKey + role));
  } catch {
    return null;
  }
}

export function saveShift(role, shift) {
  if (shift) sessionStorage.setItem(shiftStorageKey + role, JSON.stringify(shift));
  else sessionStorage.removeItem(shiftStorageKey + role);
}

export function saveMachine(key) {
  if (desktop) {
    if (desktopConnection) desktopConnection = { ...desktopConnection, paired: Boolean(key) };
    return;
  }
  if (key) localStorage.setItem(machineKey, key);
  else localStorage.removeItem(machineKey);
}

export function hasMachine() {
  return desktop ? Boolean(desktopConnection?.paired) : Boolean(localStorage.getItem(machineKey));
}

function headers(role) {
  const shift = role && readShift(role);
  const device = localStorage.getItem(machineKey);
  return {
    ...(workspace ? { 'X-Booth-Workspace': workspace } : {}),
    ...(shift ? { 'X-Booth-Shift': shift.key } : {}),
    ...(device ? { 'X-Booth-Device': device } : {}),
  };
}

export async function call(action, body = {}, role) {
  if (desktop) return desktopResult(await desktop.action(action, body));
  const response = await fetch('/__booth/action/' + action, {
    method: 'POST',
    headers: { ...headers(role), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}

export async function mediaBlob(url, role) {
  if (desktop) {
    const { bytes, type } = desktopResult(await desktop.image(url));
    return new Blob([bytes], { type });
  }
  const response = await fetch(url, { headers: headers(role) });
  if (!response.ok) {
    const failure = await response.json().catch(() => ({}));
    throw Object.assign(new Error(failure.error || 'Không tải được ảnh. Vui lòng thử lại.'), { status: response.status });
  }
  return response.blob();
}

export function installPreviewBridge() {
  let galleryUrls = [];
  const admin = (action, data) => call(action, data, 'admin');
  window.boothApi = {
    saveCustomFrame: (payload) => admin('saveCustomFrame', payload),
    syncWebFrames: () => admin('syncWebFrames'),
    toggleFrameVisibility: (frameKey) => admin('toggleFrameVisibility', { frameKey }),
    duplicateCustomFrame: (id) => admin('duplicateCustomFrame', { id }),
    deleteCustomFrame: (id) => admin('deleteCustomFrame', { id }),
    saveLocalCategory: (data) => admin('saveLocalCategory', data),
    deleteLocalCategory: (id) => admin('deleteLocalCategory', { id }),
    updateSettings: (data) => admin('updateSettings', data),
    async listSavedPhotos(options) {
      const data = await admin('listSavedPhotos', options);
      galleryUrls.forEach((url) => URL.revokeObjectURL(url));
      galleryUrls = [];
      const photos = await Promise.all(data.photos.map(async (photo) => {
        const blob = await mediaBlob(photo.thumbUrl || photo.url, 'admin');
        const assetUrl = URL.createObjectURL(blob);
        galleryUrls.push(assetUrl);
        return { ...photo, assetUrl, size: photo.size ?? blob.size };
      }));
      return { ...data, photos };
    },
    async downloadSavedPhoto(id, format) {
      const blob = await mediaBlob('/__booth/admin-media/' + encodeURIComponent(id) + '?format=' + format, 'admin');
      downloadPhotoBlob(blob, 'MYFCam-' + id, format);
    },
    async previewSavedPhoto(id) {
      const blob = await mediaBlob('/__booth/admin-media/' + encodeURIComponent(id), 'admin');
      return URL.createObjectURL(blob);
    },
    deleteSavedPhoto: (data) => admin('deleteSavedPhoto', data),
    pickDirectory: async () => ({ canceled: true }),
    openFolder: () => { window.location.assign(boothPage('/admins?section=gallery')); },
    changeAdminPin: async () => ({ ok: false, message: 'Đổi PIN trong Phần mềm của tôi trên web MYFCam.' }),
    clearLicense: async () => ({ ok: false, message: 'Quản lý kết nối trong tài khoản MYFCam.' }),
    recheckLicense: () => admin('recheck-license'),
    verifyLicense: (payload) => call('activate', payload),
  };
}


export async function downloadResultPhoto(blob, type) {
  if (blob.type !== type) throw new Error('Ảnh chưa sẵn sàng ở định dạng đã chọn.');
  const format = type === 'image/jpeg' ? 'jpeg' : 'png';
  if (desktop) {
    desktopResult(await desktop.savePhoto(format, new Uint8Array(await blob.arrayBuffer())));
    return;
  }
  downloadPhotoBlob(blob, 'MYFCam-PhotoBooth', format);
}

export function downloadPhotoBlob(blob, filename, format) {
  if (blob.type !== 'image/' + format) throw new Error('Máy chủ trả về ảnh sai định dạng.');
  const url = URL.createObjectURL(blob);
  download(url, filename + '.' + (format === 'jpeg' ? 'jpg' : 'png'));
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function download(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

export const money = (amount) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);

export const statusLabels = {
  waiting: 'Chờ thanh toán', short: 'Thiếu tiền', authorized: 'Đã mở chụp',
  review: 'Đang chọn ảnh', finished: 'Hoàn tất', expired: 'QR hết hạn', canceled: 'Đã hủy',
  payment_review: 'Thanh toán cần đối soát',
};
