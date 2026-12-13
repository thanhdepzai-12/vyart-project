const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PIN_SALT = 'myfcam-pb-desktop-v1-salt';

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function hashPin(pin) {
  return crypto
    .createHash('sha256')
    .update(`${PIN_SALT}:${String(pin || '').trim()}`)
    .digest('hex');
}

function maskLicenseKey(key) {
  const clean = String(key || '').trim();
  if (clean.length <= 12) return clean;
  return `${clean.slice(0, 8)}...${clean.slice(-6)}`;
}

function slugify(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `khung-${Date.now()}`;
}

function formatDateFolder(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTimeStamp(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}${mm}${ss}`;
}

function createStore({ app, safeStorage }) {
  const userDataDir = ensureDir(app.getPath('userData'));
  const defaultRoot = path.join(app.getPath('documents'), 'MYFCamPhotoBooth');
  const defaultCustomFramesDir = path.join(defaultRoot, 'custom-frames');
  const defaultSavedPhotosDir = path.join(defaultRoot, 'photos');
  const webFramesDir = ensureDir(path.join(userDataDir, 'web-frames'));
  const brandingDir = ensureDir(path.join(userDataDir, 'branding'));

  const configPath = path.join(userDataDir, 'config.json');
  const licensePath = path.join(userDataDir, 'license.json');
  const webCachePath = path.join(userDataDir, 'web-frames-cache.json');
  const statsPath = path.join(userDataDir, 'stats.json');

  function getDefaultConfig() {
    return {
      apiBaseUrl: 'http://localhost:8000/api/v1',
      adminPinHash: hashPin('1234'),
      customFramesDir: defaultCustomFramesDir,
      savedPhotosDir: defaultSavedPhotosDir,
      kioskAutoResetEnabled: true,
      kioskIdleSeconds: 75,
      branding: {
        shopName: 'MYFCam Photo Booth',
        wordmark: 'photobooth',
        subtitle: 'Chọn khung ảnh yêu thích và bắt đầu chụp ngay',
        auraColor: '#2ebd6b',
        defaultCountdown: 3,
        logoFile: null,
      },
      hiddenFrameKeys: [],
      localCategories: [
        {
          id: 'local-custom',
          name: 'Khung riêng',
          slug: 'khung-rieng',
          description: 'Khung ảnh tự tải lên tại máy',
          source: 'local',
        },
      ],
    };
  }

  function getConfig() {
    const defaults = getDefaultConfig();
    const saved = readJsonSafe(configPath, {});
    const merged = {
      ...defaults,
      ...saved,
      branding: {
        ...defaults.branding,
        ...(saved.branding || {}),
      },
      hiddenFrameKeys: Array.isArray(saved.hiddenFrameKeys) ? saved.hiddenFrameKeys : [],
      localCategories:
        Array.isArray(saved.localCategories) && saved.localCategories.length > 0
          ? saved.localCategories
          : defaults.localCategories,
    };
    ensureDir(merged.customFramesDir);
    return merged;
  }

  function saveConfig(patch) {
    const current = getConfig();
    const next = {
      ...current,
      ...patch,
      branding: {
        ...current.branding,
        ...(patch.branding || {}),
      },
    };
    ensureDir(next.customFramesDir);
    writeJsonAtomic(configPath, next);
    return next;
  }

  function encryptSecret(plain) {
    if (!plain) return null;
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        return {
          mode: 'safeStorage',
          value: safeStorage.encryptString(plain).toString('base64'),
        };
      }
    } catch {
      // Fallback below
    }
    return {
      mode: 'plain-b64',
      value: Buffer.from(plain, 'utf8').toString('base64'),
    };
  }

  function decryptSecret(record) {
    if (!record || !record.value) return null;
    try {
      if (record.mode === 'safeStorage' && safeStorage && safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(Buffer.from(record.value, 'base64'));
      }
      return Buffer.from(record.value, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }

  function getLicenseRaw() {
    const saved = readJsonSafe(licensePath, null);
    if (saved && saved.deviceId) {
      return saved;
    }
    const fresh = {
      deviceId: `win-${crypto.randomUUID()}`,
      valid: false,
      keyPreview: null,
      keySecret: null,
      expiresAt: null,
      activatedAt: null,
      lastVerifiedAt: null,
      lastVerifyMode: null,
      lastError: null,
    };
    writeJsonAtomic(licensePath, fresh);
    return fresh;
  }

  function isLicenseCurrentlyUsable(lic) {
    if (!lic || !lic.valid || !lic.keySecret) return false;
    if (!lic.expiresAt) return true;
    const expMs = Date.parse(lic.expiresAt);
    if (Number.isNaN(expMs)) return true;
    return Date.now() < expMs;
  }

  function getPublicLicense() {
    const lic = getLicenseRaw();
    const usable = isLicenseCurrentlyUsable(lic);
    return {
      deviceId: lic.deviceId,
      valid: usable,
      expired: Boolean(lic.valid && lic.expiresAt && !usable),
      keyPreview: lic.keyPreview,
      expiresAt: lic.expiresAt,
      activatedAt: lic.activatedAt,
      lastVerifiedAt: lic.lastVerifiedAt,
      lastVerifyMode: lic.lastVerifyMode,
      lastError: lic.lastError,
    };
  }

  function getDecryptedLicenseKey() {
    const lic = getLicenseRaw();
    return decryptSecret(lic.keySecret);
  }

  function saveLicenseState({ key, valid, expiresAt, mode = 'online', error = null }) {
    const current = getLicenseRaw();
    const nowIso = new Date().toISOString();
    const next = {
      ...current,
      valid: Boolean(valid),
      expiresAt: expiresAt ?? null,
      lastVerifiedAt: nowIso,
      lastVerifyMode: mode,
      lastError: error,
    };
    if (key) {
      next.keyPreview = maskLicenseKey(key);
      next.keySecret = encryptSecret(key);
      if (valid && !current.activatedAt) {
        next.activatedAt = nowIso;
      }
    }
    writeJsonAtomic(licensePath, next);
    return getPublicLicense();
  }

  function clearLicense() {
    const current = getLicenseRaw();
    const next = {
      deviceId: current.deviceId,
      valid: false,
      keyPreview: null,
      keySecret: null,
      expiresAt: null,
      activatedAt: null,
      lastVerifiedAt: null,
      lastVerifyMode: null,
      lastError: null,
    };
    writeJsonAtomic(licensePath, next);
    return getPublicLicense();
  }

  // Web frames cache
  function getWebFramesCache() {
    return readJsonSafe(webCachePath, {
      lastSyncedAt: null,
      categories: [],
      frames: [],
      lastError: null,
    });
  }

  function saveWebFramesCache(cache) {
    writeJsonAtomic(webCachePath, cache);
    return cache;
  }

  // Custom frames stored inside user's customFramesDir
  function getCustomFramesIndexPath() {
    const cfg = getConfig();
    ensureDir(cfg.customFramesDir);
    return path.join(cfg.customFramesDir, 'frames.json');
  }

  function getCustomFrames() {
    const indexPath = getCustomFramesIndexPath();
    const data = readJsonSafe(indexPath, []);
    return Array.isArray(data) ? data : [];
  }

  function saveCustomFrames(frames) {
    const indexPath = getCustomFramesIndexPath();
    writeJsonAtomic(indexPath, frames);
    return frames;
  }

  // Stats
  function getStats() {
    const stats = readJsonSafe(statsPath, {
      totalPhotos: 0,
      byDate: {},
      byFrame: {},
      recentSessions: [],
    });
    return {
      totalPhotos: Number(stats.totalPhotos || 0),
      byDate: stats.byDate || {},
      byFrame: stats.byFrame || {},
      recentSessions: Array.isArray(stats.recentSessions) ? stats.recentSessions : [],
    };
  }

  function recordPhotoStat({ frameKey, frameName, frameSource, dateFolder, filename }) {
    const stats = getStats();
    if (stats.recentSessions.some((session) => session.filename === filename)) return stats;
    stats.totalPhotos += 1;
    stats.byDate[dateFolder] = (stats.byDate[dateFolder] || 0) + 1;
    if (frameKey) {
      const existing = stats.byFrame[frameKey] || {
        name: frameName || 'Khung ảnh',
        source: frameSource || 'web',
        count: 0,
      };
      existing.name = frameName || existing.name;
      existing.count += 1;
      stats.byFrame[frameKey] = existing;
    }
    stats.recentSessions.unshift({
      at: new Date().toISOString(),
      dateFolder,
      filename,
      frameKey,
      frameName,
    });
    stats.recentSessions = stats.recentSessions.slice(0, 50);
    writeJsonAtomic(statsPath, stats);
    return stats;
  }

  function computeStatsSummary() {
    const stats = getStats();
    const today = formatDateFolder(new Date());
    const monthPrefix = today.slice(0, 7);
    const todayCount = Number(stats.byDate[today] || 0);
    const monthCount = Object.entries(stats.byDate).reduce(
      (sum, [dateKey, count]) => (dateKey.startsWith(monthPrefix) ? sum + Number(count || 0) : sum),
      0,
    );
    const topFrames = Object.entries(stats.byFrame)
      .map(([frameKey, info]) => ({ frameKey, ...info }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      todayCount,
      monthCount,
      totalPhotos: stats.totalPhotos,
      topFrames,
      byDate: stats.byDate,
      recentSessions: stats.recentSessions.slice(0, 12),
    };
  }

  return {
    userDataDir,
    webFramesDir,
    brandingDir,
    hashPin,
    slugify,
    formatDateFolder,
    formatTimeStamp,
    ensureDir,
    getConfig,
    saveConfig,
    getLicenseRaw,
    getPublicLicense,
    getDecryptedLicenseKey,
    saveLicenseState,
    clearLicense,
    getWebFramesCache,
    saveWebFramesCache,
    getCustomFrames,
    saveCustomFrames,
    getStats,
    recordPhotoStat,
    computeStatsSummary,
  };
}

module.exports = {
  createStore,
  hashPin,
  slugify,
  formatDateFolder,
  formatTimeStamp,
};
