const fs = require('fs');
const path = require('path');

function normalizeBaseUrl(raw) {
  return String(raw || 'http://localhost:8000/api/v1')
    .trim()
    .replace(/\/+$/, '');
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function verifyLicenseOnline(apiBaseUrl, key, deviceId) {
  const base = normalizeBaseUrl(apiBaseUrl);
  const url = `${base}/licenses/verify`;
  const cleanKey = String(key || '').trim();

  if (!/^MFC-[a-f0-9]{48}$/i.test(cleanKey)) {
    return {
      networkError: false,
      valid: false,
      expiresAt: null,
      message: 'Định dạng mã bản quyền không hợp lệ (cần dạng MFC- kèm 48 ký tự hex).',
    };
  }

  try {
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: cleanKey.toLowerCase().replace(/^mfc-/, 'MFC-'),
          device: deviceId,
        }),
      },
      10000,
    );

    if (res.status === 422) {
      const firstErr =
        res.data?.errors && typeof res.data.errors === 'object'
          ? Object.values(res.data.errors).flat()[0]
          : null;
      return {
        networkError: false,
        valid: false,
        expiresAt: null,
        message: firstErr || res.data?.message || 'Mã bản quyền không đúng định dạng.',
      };
    }

    if (!res.ok) {
      return {
        networkError: res.status >= 500,
        valid: false,
        expiresAt: null,
        message: res.data?.message || `Máy chủ trả về lỗi (${res.status}).`,
      };
    }

    const payload = res.data?.data || {};
    const valid = Boolean(payload.valid);
    return {
      networkError: false,
      valid,
      expiresAt: payload.expires_at ?? null,
      desktopPinManaged: payload.desktop_pin_managed === true,
      message: valid
        ? 'Kích hoạt bản quyền thành công!'
        : 'Mã bản quyền không hợp lệ, đã hết hạn, bị thu hồi hoặc vượt quá số thiết bị cho phép.',
    };
  } catch (error) {
    return {
      networkError: true,
      valid: false,
      expiresAt: null,
      message:
        error?.name === 'AbortError'
          ? 'Kết nối tới máy chủ bản quyền bị quá thời gian.'
          : 'Không thể kết nối tới máy chủ MYFCam. Vui lòng kiểm tra mạng hoặc địa chỉ máy chủ.',
    };
  }
}

async function verifyDesktopPinOnline(apiBaseUrl, key, deviceId, pin) {
  if (!key || !/^\d{4}$/.test(pin)) return { ok: false };
  const result = await fetchJsonWithTimeout(normalizeBaseUrl(apiBaseUrl) + '/licenses/desktop-pin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, device: deviceId, pin }),
  }, 6000).catch(() => null);
  return { ok: Boolean(result?.ok && result.data?.data?.valid) };
}

async function downloadFileToDisk(url, targetPath, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} khi tải ${url}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, targetPath);
    return targetPath;
  } finally {
    clearTimeout(timer);
  }
}

async function syncWebFrames({ apiBaseUrl, store, force = false }) {
  const base = normalizeBaseUrl(apiBaseUrl);
  const existingCache = store.getWebFramesCache();
  const existingById = new Map((existingCache.frames || []).map((f) => [String(f.id), f]));

  try {
    const catRes = await fetchJsonWithTimeout(`${base}/photobooth/categories`, {}, 10000);
    if (!catRes.ok) {
      throw new Error(catRes.data?.message || `Không thể tải danh mục khung (${catRes.status})`);
    }
    const categories = Array.isArray(catRes.data?.data) ? catRes.data.data : [];

    // Fetch all pages of frames
    const rawFrames = [];
    let page = 1;
    let lastPage = 1;
    do {
      const frameRes = await fetchJsonWithTimeout(
        `${base}/photobooth/frames?per_page=50&page=${page}`,
        {},
        12000,
      );
      if (!frameRes.ok) {
        throw new Error(frameRes.data?.message || `Không thể tải danh sách khung (${frameRes.status})`);
      }
      const list = Array.isArray(frameRes.data?.data) ? frameRes.data.data : [];
      rawFrames.push(...list);
      lastPage = Number(frameRes.data?.meta?.last_page || 1);
      page += 1;
    } while (page <= lastPage && page <= 20);

    const syncedFrames = [];
    let downloadedCount = 0;

    for (const item of rawFrames) {
      const prev = existingById.get(String(item.id));
      const frameFileName = `web-${item.id}-frame.png`;
      const thumbFileName = `web-${item.id}-thumb.png`;
      const frameDest = path.join(store.webFramesDir, frameFileName);
      const thumbDest = path.join(store.webFramesDir, thumbFileName);

      const sameVersion =
        !force &&
        prev &&
        prev.updated_at === item.updated_at &&
        prev.frame_url === item.frame_url &&
        fs.existsSync(frameDest);

      let localFrameFile = fs.existsSync(frameDest) ? frameFileName : null;
      let localThumbFile = fs.existsSync(thumbDest) ? thumbFileName : null;

      if (!sameVersion && item.frame_url) {
        try {
          await downloadFileToDisk(item.frame_url, frameDest);
          localFrameFile = frameFileName;
          downloadedCount += 1;
        } catch {
          // Keep previous cached file if available
        }
      }

      if (item.thumbnail_url && item.thumbnail_url !== item.frame_url) {
        const sameThumb =
          !force &&
          prev &&
          prev.updated_at === item.updated_at &&
          prev.thumbnail_url === item.thumbnail_url &&
          fs.existsSync(thumbDest);
        if (!sameThumb) {
          try {
            await downloadFileToDisk(item.thumbnail_url, thumbDest);
            localThumbFile = thumbFileName;
          } catch {
            localThumbFile = localFrameFile;
          }
        }
      } else {
        localThumbFile = localFrameFile;
      }

      if (!localFrameFile) continue;

      syncedFrames.push({
        id: item.id,
        frameKey: `web:${item.id}`,
        source: 'web',
        category_id: item.category_id,
        category: item.category || null,
        name: item.name,
        slug: item.slug,
        description: item.description || '',
        frame_url: item.frame_url,
        thumbnail_url: item.thumbnail_url || item.frame_url,
        localFrameFile,
        localThumbFile: localThumbFile || localFrameFile,
        canvas_width: item.canvas_width,
        canvas_height: item.canvas_height,
        photo_count: item.photo_count,
        layout_config: item.layout_config,
        is_featured: Boolean(item.is_featured),
        is_active: item.is_active !== false,
        sort_order: Number(item.sort_order || 0),
        updated_at: item.updated_at || null,
      });
    }

    const nextCache = {
      lastSyncedAt: new Date().toISOString(),
      categories: categories.map((cat) => ({
        id: `web:${cat.id}`,
        rawId: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description || '',
        source: 'web',
      })),
      frames: syncedFrames,
      lastError: null,
    };

    store.saveWebFramesCache(nextCache);
    return {
      ok: true,
      syncedCount: syncedFrames.length,
      downloadedCount,
      lastSyncedAt: nextCache.lastSyncedAt,
      message: `Đã đồng bộ ${syncedFrames.length} khung từ Web MYFCam (${downloadedCount} tệp cập nhật mới).`,
    };
  } catch (error) {
    const errMsg =
      error?.name === 'AbortError'
        ? 'Quá thời gian kết nối tới Web MYFCam. Đang dùng bộ khung đã lưu offline.'
        : error?.message || 'Không thể đồng bộ khung từ Web. Đang dùng bộ khung offline.';
    store.saveWebFramesCache({
      ...existingCache,
      lastError: errMsg,
    });
    return {
      ok: false,
      syncedCount: (existingCache.frames || []).length,
      downloadedCount: 0,
      lastSyncedAt: existingCache.lastSyncedAt,
      message: errMsg,
    };
  }
}

module.exports = {
  verifyDesktopPinOnline,
  normalizeBaseUrl,
  verifyLicenseOnline,
  syncWebFrames,
};
