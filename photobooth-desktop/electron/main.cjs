const { app, BrowserWindow, ipcMain, dialog, shell, session, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');

const { createStore } = require('./store.cjs');
const { createLanServer } = require('./lanServer.cjs');
const { verifyLicenseOnline, verifyDesktopPinOnline, syncWebFrames, normalizeBaseUrl } = require('./syncService.cjs');
const { createCloudPhotos, isLocalPhotoDownload, photoShareUrl } = require('./cloudPhotos.cjs');

let mainWindow = null;
let store = null;
let lanServer = null;

function decodeDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Dữ liệu hình ảnh không hợp lệ.');
  }
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  };
}

function buildPublicConfig() {
  const cfg = store.getConfig();
  const logoUrl = cfg.branding?.logoFile
    ? `${lanServer.buildAssetUrl('branding', cfg.branding.logoFile)}?v=${encodeURIComponent(cfg.branding.logoUpdatedAt || '1')}`
    : null;
  return {
    apiBaseUrl: cfg.apiBaseUrl,
    desktopPinManaged: Boolean(cfg.desktopPinManaged),
    customFramesDir: cfg.customFramesDir,
    savedPhotosDir: cfg.savedPhotosDir,
    kioskAutoResetEnabled: Boolean(cfg.kioskAutoResetEnabled),
    kioskIdleSeconds: Number(cfg.kioskIdleSeconds || 75),
    branding: {
      ...cfg.branding,
      logoUrl,
    },
    hiddenFrameKeys: cfg.hiddenFrameKeys || [],
    localCategories: cfg.localCategories || [],
  };
}

function buildMergedCategories() {
  const cfg = store.getConfig();
  const webCache = store.getWebFramesCache();
  const webCats = Array.isArray(webCache.categories) ? webCache.categories : [];
  const localCats = Array.isArray(cfg.localCategories) ? cfg.localCategories : [];
  return [...localCats, ...webCats];
}

function buildMergedFrames() {
  const cfg = store.getConfig();
  const hiddenSet = new Set(cfg.hiddenFrameKeys || []);
  const webCache = store.getWebFramesCache();
  const customFrames = store.getCustomFrames();
  const localCatById = new Map((cfg.localCategories || []).map((c) => [c.id, c]));

  const customMapped = [];
  for (const item of customFrames) {
    const filePath = path.join(cfg.customFramesDir, item.fileName || '');
    if (!item.fileName || !fs.existsSync(filePath)) continue;
    const frameKey = `custom:${item.id}`;
    const ver = encodeURIComponent(item.updated_at || item.created_at || '1');
    const url = `${lanServer.buildAssetUrl('custom-frames', item.fileName)}?v=${ver}`;
    const cat = localCatById.get(item.category_id) || cfg.localCategories?.[0] || null;
    customMapped.push({
      ...item,
      frameKey,
      source: 'custom',
      categoryKey: cat?.id || 'local-custom',
      category: cat ? { id: cat.id, name: cat.name, slug: cat.slug } : null,
      frame_url: url,
      thumbnail_url: url,
      visible: !hiddenSet.has(frameKey),
    });
  }

  const webMapped = [];
  for (const item of webCache.frames || []) {
    const framePath = path.join(store.webFramesDir, item.localFrameFile || '');
    if (!item.localFrameFile || !fs.existsSync(framePath)) continue;
    const frameKey = `web:${item.id}`;
    const ver = encodeURIComponent(item.updated_at || webCache.lastSyncedAt || '1');
    const frameUrl = `${lanServer.buildAssetUrl('web-frames', item.localFrameFile)}?v=${ver}`;
    const thumbFile =
      item.localThumbFile && fs.existsSync(path.join(store.webFramesDir, item.localThumbFile))
        ? item.localThumbFile
        : item.localFrameFile;
    const thumbUrl = `${lanServer.buildAssetUrl('web-frames', thumbFile)}?v=${ver}`;
    webMapped.push({
      ...item,
      frameKey,
      source: 'web',
      categoryKey: item.category_id ? `web:${item.category_id}` : null,
      frame_url: frameUrl,
      thumbnail_url: thumbUrl,
      visible: !hiddenSet.has(frameKey),
    });
  }

  // Sort custom newest first, then web frames by sort_order
  customMapped.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  webMapped.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));

  return [...customMapped, ...webMapped];
}

function getSyncMeta() {
  const webCache = store.getWebFramesCache();
  return {
    lastSyncedAt: webCache.lastSyncedAt || null,
    lastError: webCache.lastError || null,
    webFrameCount: Array.isArray(webCache.frames) ? webCache.frames.length : 0,
  };
}

function registerIpcHandlers() {
  const cloudPhotos = createCloudPhotos(store);
  let activationRequest = 0;

  function isCurrentLicense(key, apiBaseUrl) {
    return store.getDecryptedLicenseKey() === key && store.getConfig().apiBaseUrl === apiBaseUrl;
  }

  // 1. Bootstrap + background online re-verify & auto-sync
  ipcMain.handle('app:bootstrap', async () => {
    const license = store.getPublicLicense();
    const config = buildPublicConfig();
    const frames = buildMergedFrames();
    const categories = buildMergedCategories();
    const stats = store.computeStatsSummary();
    const syncMeta = getSyncMeta();

    return {
      license,
      config,
      frames,
      categories,
      stats,
      syncMeta,
      appVersion: app.getVersion(),
    };
  });

  // Silent startup re-verify + auto-sync (called by renderer right after first paint so startup is instant!)
  ipcMain.handle('app:startupSync', async () => {
    const cfg = store.getConfig();
    const storedKey = store.getDecryptedLicenseKey();
    const rawLic = store.getLicenseRaw();

    if (storedKey && rawLic.valid) {
      const check = await verifyLicenseOnline(cfg.apiBaseUrl, storedKey, rawLic.deviceId);
      if (isCurrentLicense(storedKey, cfg.apiBaseUrl) && !check.networkError) {
        store.saveLicenseState({
          key: storedKey,
          valid: check.valid,
          expiresAt: check.expiresAt,
          mode: 'online',
          error: check.valid ? null : check.message,
        });
      } else if (isCurrentLicense(storedKey, cfg.apiBaseUrl)) {
        // Offline grace: keep existing cached valid state while unexpired
        store.saveLicenseState({
          valid: store.getPublicLicense().valid,
          expiresAt: rawLic.expiresAt,
          mode: 'offline-cache',
          error: null,
        });
      }
    }

    let syncResult = null;
    if (store.getPublicLicense().valid) {
      syncResult = await syncWebFrames({ apiBaseUrl: store.getConfig().apiBaseUrl, store, force: false });
    }

    return {
      license: store.getPublicLicense(),
      syncResult,
      frames: buildMergedFrames(),
      categories: buildMergedCategories(),
      syncMeta: getSyncMeta(),
    };
  });

  // 2. License handlers
  ipcMain.handle('license:verify', async (_event, { key, apiBaseUrl }) => {
    const request = ++activationRequest;
    const currentApiBaseUrl = store.getConfig().apiBaseUrl;
    const targetApiBaseUrl = normalizeBaseUrl(String(apiBaseUrl ?? '').trim() || currentApiBaseUrl);
    const rawLic = store.getLicenseRaw();
    const result = await verifyLicenseOnline(targetApiBaseUrl, key, rawLic.deviceId);

    if (request !== activationRequest) {
      return { ok: false, message: 'Đã có thao tác khác với bản quyền trên thiết bị này.' };
    }

    if (result.networkError) {
      return {
        ok: false,
        networkError: true,
        message: result.message,
        license: store.getPublicLicense(),
      };
    }

    if (!result.valid) {
      return {
        ok: false,
        networkError: false,
        message: result.message,
        license: store.getPublicLicense(),
      };
    }

    store.saveConfig({ apiBaseUrl: targetApiBaseUrl, desktopPinManaged: result.desktopPinManaged });
    store.saveLicenseState({
      key: String(key || '').trim().toLowerCase().replace(/^mfc-/, 'MFC-'),
      valid: true,
      expiresAt: result.expiresAt,
      mode: 'online',
      error: null,
    });

    // Immediately sync frames from MYFCam web on successful activation!
    const syncResult = await syncWebFrames({ apiBaseUrl: targetApiBaseUrl, store, force: false });

    if (request !== activationRequest) {
      return { ok: false, message: 'Đã có thao tác khác với bản quyền trên thiết bị này.' };
    }

    return {
      ok: true,
      message: result.message,
      license: store.getPublicLicense(),
      config: buildPublicConfig(),
      syncResult,
      frames: buildMergedFrames(),
      categories: buildMergedCategories(),
      syncMeta: getSyncMeta(),
    };
  });

  ipcMain.handle('license:recheck', async () => {
    const cfg = store.getConfig();
    const rawLic = store.getLicenseRaw();
    const storedKey = store.getDecryptedLicenseKey();
    if (!storedKey) {
      return {
        ok: false,
        message: 'Chưa có mã bản quyền được lưu trên thiết bị này.',
        license: store.getPublicLicense(),
      };
    }
    const result = await verifyLicenseOnline(cfg.apiBaseUrl, storedKey, rawLic.deviceId);
    if (!isCurrentLicense(storedKey, cfg.apiBaseUrl)) {
      const license = store.getPublicLicense();
      return { ok: license.valid, message: 'Thông tin bản quyền đã được cập nhật.', license };
    }
    if (result.networkError) {
      const current = store.getPublicLicense();
      return {
        ok: current.valid,
        offline: true,
        message: current.valid
          ? 'Không có kết nối mạng. Đang sử dụng bản quyền đã kích hoạt ở chế độ Offline.'
          : result.message,
        license: current,
      };
    }
    const saved = store.saveLicenseState({
      key: storedKey,
      valid: result.valid,
      expiresAt: result.expiresAt,
      mode: 'online',
      error: result.valid ? null : result.message,
    });
    return {
      ok: result.valid,
      message: result.message,
      license: saved,
    };
  });

  ipcMain.handle('license:clear', async () => {
    activationRequest += 1;
    const cleared = store.clearLicense();
    return { ok: true, license: cleared };
  });

  // 3. Admin PIN
  ipcMain.handle('admin:verifyPin', async (_event, { pin }) => {
    const cfg = store.getConfig();
    if (cfg.desktopPinManaged) {
      return verifyDesktopPinOnline(cfg.apiBaseUrl, store.getDecryptedLicenseKey(), store.getLicenseRaw().deviceId, String(pin || ''));
    }
    const ok = store.hashPin(pin) === cfg.adminPinHash;
    return { ok };
  });

  ipcMain.handle('admin:changePin', async (_event, { currentPin, newPin }) => {
    const cfg = store.getConfig();
    if (cfg.desktopPinManaged) return { ok: false, message: 'Đổi PIN trong tài khoản mua phần mềm MYFCam.' };
    if (store.hashPin(currentPin) !== cfg.adminPinHash) {
      return { ok: false, message: 'Mã PIN hiện tại không chính xác.' };
    }
    const cleanNew = String(newPin || '').trim();
    if (!/^\d{4,6}$/.test(cleanNew)) {
      return { ok: false, message: 'Mã PIN mới phải gồm 4 đến 6 chữ số.' };
    }
    store.saveConfig({ adminPinHash: store.hashPin(cleanNew) });
    return { ok: true, message: 'Đã cập nhật mã PIN Quản trị thành công.' };
  });

  // 4. Frames (Web Sync + Custom CRUD + Visibility)
  ipcMain.handle('frames:list', async () => {
    return {
      frames: buildMergedFrames(),
      categories: buildMergedCategories(),
      syncMeta: getSyncMeta(),
    };
  });

  ipcMain.handle('frames:syncWeb', async (_event, { force = false } = {}) => {
    const cfg = store.getConfig();
    const syncResult = await syncWebFrames({ apiBaseUrl: cfg.apiBaseUrl, store, force: Boolean(force) });
    return {
      ...syncResult,
      frames: buildMergedFrames(),
      categories: buildMergedCategories(),
      syncMeta: getSyncMeta(),
    };
  });

  ipcMain.handle('frames:toggleVisibility', async (_event, { frameKey }) => {
    const cfg = store.getConfig();
    const set = new Set(cfg.hiddenFrameKeys || []);
    let visible;
    if (set.has(frameKey)) {
      set.delete(frameKey);
      visible = true;
    } else {
      set.add(frameKey);
      visible = false;
    }
    store.saveConfig({ hiddenFrameKeys: Array.from(set) });
    return {
      ok: true,
      frameKey,
      visible,
      frames: buildMergedFrames(),
      config: buildPublicConfig(),
    };
  });

  ipcMain.handle('frames:saveCustom', async (_event, payload) => {
    const cfg = store.getConfig();
    store.ensureDir(cfg.customFramesDir);
    const list = store.getCustomFrames();

    const name = String(payload?.name || '').trim();
    if (!name) {
      throw new Error('Vui lòng nhập tên khung ảnh.');
    }

    const nowIso = new Date().toISOString();
    const editingId = payload?.id ? String(payload.id) : null;
    const existingIndex = editingId ? list.findIndex((f) => String(f.id) === editingId) : -1;
    const existing = existingIndex >= 0 ? list[existingIndex] : null;

    let fileName = existing?.fileName || null;
    if (payload?.pngDataUrl) {
      const { buffer } = decodeDataUrl(payload.pngDataUrl);
      const slugBase = store.slugify(name);
      const newFile = `${slugBase}-${crypto.randomBytes(3).toString('hex')}.png`;
      const destPath = path.join(cfg.customFramesDir, newFile);
      fs.writeFileSync(destPath, buffer);
      // Clean up old file if replaced
      if (existing?.fileName && existing.fileName !== newFile) {
        const oldPath = path.join(cfg.customFramesDir, existing.fileName);
        if (fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }
      fileName = newFile;
    }

    if (!fileName) {
      throw new Error('Vui lòng chọn tệp khung PNG trong suốt.');
    }

    const layoutConfig = payload.layout_config || {
      canvas: { width: Number(payload.canvas_width || 1200), height: Number(payload.canvas_height || 3600) },
      photoCount: Number(payload.photo_count || 4),
      slots: [],
    };
    const canvasWidth = Number(layoutConfig?.canvas?.width || payload.canvas_width || 1200);
    const canvasHeight = Number(layoutConfig?.canvas?.height || payload.canvas_height || 3600);
    const photoCount = Number(layoutConfig?.photoCount || payload.photo_count || 4);

    const record = {
      id: existing ? existing.id : `cf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      source: 'custom',
      name,
      slug: store.slugify(name),
      category_id: payload.category_id || cfg.localCategories?.[0]?.id || 'local-custom',
      description: String(payload.description || '').trim(),
      fileName,
      canvas_width: canvasWidth,
      canvas_height: canvasHeight,
      photo_count: photoCount,
      layout_config: layoutConfig,
      is_active: true,
      is_featured: Boolean(payload.is_featured),
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };

    if (existingIndex >= 0) {
      list[existingIndex] = record;
    } else {
      list.unshift(record);
    }

    store.saveCustomFrames(list);
    return {
      ok: true,
      frame: record,
      frames: buildMergedFrames(),
    };
  });

  ipcMain.handle('frames:duplicateCustom', async (_event, { id }) => {
    const cfg = store.getConfig();
    const list = store.getCustomFrames();
    const original = list.find((f) => String(f.id) === String(id));
    if (!original) {
      throw new Error('Không tìm thấy khung cần nhân bản.');
    }
    const srcPath = path.join(cfg.customFramesDir, original.fileName);
    if (!fs.existsSync(srcPath)) {
      throw new Error('Không tìm thấy tệp PNG gốc của khung.');
    }
    const newId = `cf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const newName = `${original.name} (Bản sao)`;
    const newFile = `${store.slugify(newName)}-${crypto.randomBytes(3).toString('hex')}.png`;
    fs.copyFileSync(srcPath, path.join(cfg.customFramesDir, newFile));

    const nowIso = new Date().toISOString();
    const copy = {
      ...original,
      id: newId,
      name: newName,
      slug: store.slugify(newName),
      fileName: newFile,
      created_at: nowIso,
      updated_at: nowIso,
    };
    list.unshift(copy);
    store.saveCustomFrames(list);
    return { ok: true, frame: copy, frames: buildMergedFrames() };
  });

  ipcMain.handle('frames:deleteCustom', async (_event, { id }) => {
    const cfg = store.getConfig();
    const list = store.getCustomFrames();
    const target = list.find((f) => String(f.id) === String(id));
    if (!target) {
      return { ok: false, frames: buildMergedFrames() };
    }
    const next = list.filter((f) => String(f.id) !== String(id));
    store.saveCustomFrames(next);
    if (target.fileName) {
      const filePath = path.join(cfg.customFramesDir, target.fileName);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // ignore
        }
      }
    }
    // Remove from hidden keys if present
    const hidden = (cfg.hiddenFrameKeys || []).filter((k) => k !== `custom:${id}`);
    store.saveConfig({ hiddenFrameKeys: hidden });
    return { ok: true, frames: buildMergedFrames() };
  });

  // 5. Local categories
  ipcMain.handle('categories:saveLocal', async (_event, { id, name, description }) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Tên danh mục không được để trống.');
    const cfg = store.getConfig();
    const cats = [...(cfg.localCategories || [])];
    if (id) {
      const idx = cats.findIndex((c) => c.id === id);
      if (idx >= 0) {
        cats[idx] = {
          ...cats[idx],
          name: cleanName,
          slug: store.slugify(cleanName),
          description: String(description || '').trim(),
        };
      }
    } else {
      cats.push({
        id: `local-${Date.now()}`,
        name: cleanName,
        slug: store.slugify(cleanName),
        description: String(description || '').trim(),
        source: 'local',
      });
    }
    store.saveConfig({ localCategories: cats });
    return { ok: true, categories: buildMergedCategories(), config: buildPublicConfig() };
  });

  ipcMain.handle('categories:deleteLocal', async (_event, { id }) => {
    if (id === 'local-custom') {
      throw new Error('Không thể xóa danh mục mặc định "Khung riêng".');
    }
    const cfg = store.getConfig();
    const cats = (cfg.localCategories || []).filter((c) => c.id !== id);
    store.saveConfig({ localCategories: cats });
    return { ok: true, categories: buildMergedCategories(), config: buildPublicConfig() };
  });

  ipcMain.handle('photos:saveComposed', async (_event, { dataUrl, uploadId, frameKey, frameName, frameSource }) => {
    const photo = await cloudPhotos.save(dataUrl, uploadId);
    const share = photoShareUrl(photo.share_url, store.getConfig().apiBaseUrl);
    const canShareToPhone = share?.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(share.hostname);
    if (photo.newly_saved !== false) {
      store.recordPhotoStat({ frameKey, frameName, frameSource, dateFolder: photo.date, filename: photo.filename });
    }
    return {
      ok: true,
      filename: photo.filename,
      dateFolder: photo.date,
      localGallery: Boolean(photo.local_gallery),
      shareUrl: share?.href || null,
      qrDataUrl: canShareToPhone ? await QRCode.toDataURL(share.href, {
        width: 360,
        margin: 2,
        color: { dark: '#13261b', light: '#ffffff' },
      }) : null,
      stats: store.computeStatsSummary(),
    };
  });

  ipcMain.handle('photos:openShare', async (_event, { url }) => {
    const share = photoShareUrl(url, store.getConfig().apiBaseUrl);
    if (!share) throw new Error('Liên kết xem ảnh không hợp lệ.');
    await shell.openExternal(share.href);
  });

  ipcMain.handle('photos:list', async (_event, { dateFilter = '', page = 1 } = {}) => {
    const response = await cloudPhotos.list(dateFilter, page);
    return {
      photos: response.data.map((photo) => ({ ...photo, dateFolder: photo.date, assetUrl: photo.url })),
      lastPage: response.meta.last_page,
      localGallery: Boolean(response.meta.local_gallery),
    };
  });

  ipcMain.handle('photos:delete', async (_event, { id }) => {
    await cloudPhotos.delete(id);
    return { ok: true };
  });

  ipcMain.handle('photos:download', async (_event, { id, format }) => {
    const url = new URL(await cloudPhotos.download(id, format));
    if (isLocalPhotoDownload(url, store.getConfig().apiBaseUrl)) {
      mainWindow.webContents.downloadURL(url.href);
      return;
    }
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.r2.cloudflarestorage.com')) {
      throw new Error('Địa chỉ tải ảnh không hợp lệ.');
    }
    await shell.openExternal(url.href);
  });

  // 8. Settings, Branding & Directories
  ipcMain.handle('settings:update', async (_event, patch) => {
    const cfg = store.getConfig();
    const nextPatch = {};

    if (patch.apiBaseUrl !== undefined) {
      nextPatch.apiBaseUrl = normalizeBaseUrl(patch.apiBaseUrl);
    }
    if (patch.kioskAutoResetEnabled !== undefined) {
      nextPatch.kioskAutoResetEnabled = Boolean(patch.kioskAutoResetEnabled);
    }
    if (patch.kioskIdleSeconds !== undefined) {
      nextPatch.kioskIdleSeconds = Math.max(15, Math.min(600, Math.round(Number(patch.kioskIdleSeconds) || 75)));
    }

    if (patch.branding) {
      const nextBrand = { ...cfg.branding };
      if (patch.branding.shopName !== undefined) nextBrand.shopName = String(patch.branding.shopName).trim() || 'MYFCam Photo Booth';
      if (patch.branding.wordmark !== undefined) nextBrand.wordmark = String(patch.branding.wordmark).trim() || 'photobooth';
      if (patch.branding.subtitle !== undefined) nextBrand.subtitle = String(patch.branding.subtitle).trim();
      if (patch.branding.auraColor !== undefined) nextBrand.auraColor = String(patch.branding.auraColor).trim() || '#2ebd6b';
      if (patch.branding.defaultCountdown !== undefined) {
        const cd = Number(patch.branding.defaultCountdown);
        nextBrand.defaultCountdown = [3, 5, 10].includes(cd) ? cd : 3;
      }
      if (patch.branding.removeLogo) {
        if (cfg.branding.logoFile) {
          const oldLogo = path.join(store.brandingDir, cfg.branding.logoFile);
          if (fs.existsSync(oldLogo)) {
            try {
              fs.unlinkSync(oldLogo);
            } catch {
              // ignore
            }
          }
        }
        nextBrand.logoFile = null;
        nextBrand.logoUpdatedAt = null;
      } else if (patch.branding.logoDataUrl) {
        const { mimeType, buffer } = decodeDataUrl(patch.branding.logoDataUrl);
        const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
        const fileName = `shop-logo.${ext}`;
        fs.writeFileSync(path.join(store.brandingDir, fileName), buffer);
        nextBrand.logoFile = fileName;
        nextBrand.logoUpdatedAt = String(Date.now());
      }
      nextPatch.branding = nextBrand;
    }

    store.saveConfig(nextPatch);
    return { ok: true, config: buildPublicConfig() };
  });

  ipcMain.handle('settings:pickDirectory', async (_event, { field }) => {
    if (field !== 'customFramesDir') {
      throw new Error('Trường thư mục không hợp lệ.');
    }
    const cfg = store.getConfig();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn thư mục lưu khung ảnh riêng',
      defaultPath: cfg[field],
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) {
      return { canceled: true, config: buildPublicConfig() };
    }
    const chosen = result.filePaths[0];
    store.saveConfig({ [field]: chosen });
    return {
      canceled: false,
      path: chosen,
      config: buildPublicConfig(),
      frames: buildMergedFrames(),
    };
  });

  ipcMain.handle('system:openFolder', async (_event, { target }) => {
    const cfg = store.getConfig();
    if (target !== 'customFramesDir' && target !== 'savedPhotosDir') return { ok: false };
    if (!fs.existsSync(cfg[target])) return { ok: false };
    await shell.openPath(cfg[target]);
    return { ok: true };
  });

  ipcMain.handle('system:toggleFullscreen', async () => {
    if (!mainWindow) return { isFullscreen: false };
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return { isFullscreen: next };
  });

  ipcMain.handle('system:isFullscreen', async () => {
    return { isFullscreen: Boolean(mainWindow?.isFullScreen()) };
  });

  ipcMain.handle('stats:get', async () => {
    return store.computeStatsSummary();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'MYFCam Photo Booth',
    backgroundColor: '#ffffff',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  // Auto-grant webcam & USB HDMI capture card permissions cleanly inside Desktop Booth
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'fullscreen' || permission === 'clipboard-read') {
      callback(true);
      return;
    }
    callback(false);
  });

  store = createStore({ app, safeStorage });
  lanServer = createLanServer({ store });
  await lanServer.start(47890);

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (lanServer) lanServer.stop();
  if (process.platform !== 'darwin') app.quit();
});
