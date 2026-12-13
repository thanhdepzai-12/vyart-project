const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const TIMEOUT_MS = 45000;
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

function cloudEndpoint(baseUrl) {
  const base = new URL(String(baseUrl).trim());
  const loopback = LOOPBACK_HOSTS.includes(base.hostname);
  if (base.username || base.password || base.search || base.hash ||
      (base.protocol !== 'https:' && !(base.protocol === 'http:' && loopback))) {
    throw new Error('Kho ảnh cần địa chỉ API HTTPS hoặc máy chủ local.');
  }
  return `${base.href.replace(/\/+$/, '')}/desktop/photos`;
}

function isLocalPhotoDownload(url, apiBaseUrl) {
  return LOOPBACK_HOSTS.includes(url.hostname)
    && !url.username && !url.password
    && url.origin === new URL(cloudEndpoint(apiBaseUrl)).origin
    && (url.pathname.startsWith('/storage/desktop/photo-tests/') ||
      /^\/desktop\/share\/\d+\/image$/.test(url.pathname))
    && url.searchParams.has('signature');
}

function photoShareUrl(value, apiBaseUrl) {
  try {
    const link = new URL(value);
    const endpoint = new URL(cloudEndpoint(apiBaseUrl));
    if (link.origin === endpoint.origin && !link.username && !link.password
        && /^\/desktop\/share\/\d+$/.test(link.pathname) && link.searchParams.has('signature')) return link;
  } catch {}
  return null;
}

function composedPhotoForm(dataUrl, uploadId) {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!match) throw new Error('Ảnh ghép phải là PNG hoặc JPG.');
  if (match[2].length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4) throw new Error('Ảnh ghép vượt giới hạn 15 MB.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('Ảnh ghép vượt giới hạn 15 MB.');

  const data = new FormData();
  data.set('upload_id', uploadId);
  data.set('photo', new Blob([bytes], { type: match[1] }), match[1] === 'image/png' ? 'photo.png' : 'photo.jpg');
  return data;
}

function createCloudPhotos(store) {
  async function request(path = '', options = {}) {
    const key = store.getDecryptedLicenseKey();
    if (!key || !store.getPublicLicense().valid) throw new Error('Hãy kích hoạt bản quyền để mở kho ảnh.');
    const endpoint = cloudEndpoint(store.getConfig().apiBaseUrl);
    const device = store.getLicenseRaw().deviceId;

    let response;
    try {
      response = await fetch(endpoint + path, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: 'application/json', Authorization: `Bearer ${key}`, 'X-MYFCam-Device': device },
      });
    } catch {
      throw new Error('Không thể kết nối tới kho ảnh MYFCam. Kiểm tra mạng rồi thử lại.');
    }
    if (response.status === 204) return null;

    const payload = await response.json().catch(() => null);
    if (response.ok && payload?.success) return payload;
    if (response.status === 413) throw new Error('Máy chủ từ chối vì ảnh quá lớn. Hãy chọn JPG rồi thử lại.');
    if (response.status === 429) throw new Error('Đã gửi nhiều yêu cầu. Hãy chờ một lúc rồi thử lại.');
    if (response.status === 403 || response.status === 422 || response.status === 503) {
      throw new Error(Object.values(payload?.errors || {}).flat()[0] || payload?.message || 'Kho ảnh MYFCam đang tạm gián đoạn.');
    }
    throw new Error(response.status === 404 ? 'Không tìm thấy ảnh hoặc máy chủ chưa hỗ trợ kho ảnh.' : 'Kho ảnh MYFCam đang tạm gián đoạn.');
  }

  return {
    async save(dataUrl, uploadId) {
      const payload = await request('', { method: 'POST', body: composedPhotoForm(dataUrl, uploadId) });
      return payload.data;
    },
    list(date, page) {
      const params = new URLSearchParams({ page: String(page) });
      if (date) params.set('date', date);
      return request(`?${params}`);
    },
    async download(id, format = 'png') {
      if (format !== 'png' && format !== 'jpeg') throw new Error('Chỉ hỗ trợ ảnh PNG hoặc JPEG.');
      const payload = await request(`/${encodeURIComponent(id)}/download?format=${format}`);
      return payload.data.url;
    },
    delete(id) {
      return request(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  };
}

module.exports = { createCloudPhotos, isLocalPhotoDownload, photoShareUrl };
