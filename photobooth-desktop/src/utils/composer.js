import { boothAssetUrl, desktopFrameBlob } from '../preview/client';

export const PHOTOBOOTH_FILTERS = [
  { id: 'original', label: 'Original', cssFilter: 'none', tint: null },
  { id: 'bw', label: 'Black & White', cssFilter: 'grayscale(100%) contrast(1.08)', tint: null },
  {
    id: 'vintage',
    label: 'Vintage',
    cssFilter: 'sepia(35%) contrast(1.08) brightness(0.96) saturate(0.85)',
    tint: 'rgba(182, 138, 82, 0.12)',
  },
  {
    id: 'warm',
    label: 'Warm',
    cssFilter: 'saturate(1.18) brightness(1.03) sepia(18%)',
    tint: 'rgba(255, 178, 92, 0.1)',
  },
  {
    id: 'cool',
    label: 'Cool',
    cssFilter: 'saturate(1.05) contrast(1.04) hue-rotate(-10deg) brightness(1.02)',
    tint: 'rgba(92, 165, 235, 0.12)',
  },
  {
    id: 'sepia',
    label: 'Sepia',
    cssFilter: 'sepia(82%) contrast(1.04) brightness(0.97)',
    tint: 'rgba(130, 88, 42, 0.08)',
  },
  {
    id: 'film',
    label: 'Film',
    cssFilter: 'contrast(1.14) saturate(0.92) brightness(0.98) sepia(12%)',
    tint: 'rgba(24, 52, 42, 0.1)',
    vignette: 0.22,
  },
  {
    id: 'soft-pink',
    label: 'Soft Pink',
    cssFilter: 'brightness(1.05) contrast(0.96) saturate(1.1)',
    tint: 'rgba(255, 175, 205, 0.18)',
  },
];

export const COUNTDOWN_OPTIONS = [0, 3, 5, 10];
export const DEFAULT_CAPTURE_COUNT = 4;

export function getFilterById(filterId) {
  return PHOTOBOOTH_FILTERS.find((item) => item.id === filterId) || PHOTOBOOTH_FILTERS[0];
}

export function normalizeLayoutConfig(raw, fallbackWidth = 1200, fallbackHeight = 3600) {
  const parsed = typeof raw === 'string' ? safeJsonParse(raw) : raw;
  const width = clampPositiveInt(parsed?.canvas?.width, fallbackWidth, 200, 8000);
  const height = clampPositiveInt(parsed?.canvas?.height, fallbackHeight, 200, 8000);
  const rawSlots = Array.isArray(parsed?.slots) ? parsed.slots : [];

  const slots = rawSlots.map((slot, index) => ({
    id: Number.isFinite(Number(slot?.id)) ? Number(slot.id) : index + 1,
    captureIndex: Math.max(0, Math.floor(Number(slot?.captureIndex ?? index))),
    x: Math.round(Number(slot?.x ?? 0)),
    y: Math.round(Number(slot?.y ?? 0)),
    width: Math.max(20, Math.round(Number(slot?.width ?? 400))),
    height: Math.max(20, Math.round(Number(slot?.height ?? 300))),
    rotation: clampNumber(Number(slot?.rotation ?? 0), -360, 360),
    fit: slot?.fit === 'contain' ? 'contain' : 'cover',
  }));

  const maxCaptureIndex = slots.reduce((max, slot) => Math.max(max, slot.captureIndex), -1);
  const photoCount = Math.max(1, maxCaptureIndex + 1, Number(parsed?.photoCount || 0) || slots.length || 1);

  return {
    canvas: { width, height },
    photoCount,
    slots,
  };
}

export function getRequiredPhotoCount(frame) {
  const layout = normalizeLayoutConfig(
    frame?.layout_config || frame?.layoutConfig,
    frame?.canvas_width || frame?.canvasWidth || 1200,
    frame?.canvas_height || frame?.canvasHeight || 3600,
  );
  if (layout.slots.length === 0) {
    return Math.max(1, Number(frame?.photo_count || frame?.photoCount || 1));
  }
  const uniqueIndices = new Set(layout.slots.map((slot) => slot.captureIndex));
  const maxIndex = Math.max(...layout.slots.map((slot) => slot.captureIndex));
  return Math.max(uniqueIndices.size, maxIndex + 1);
}

export function computeImageFitRect(srcWidth, srcHeight, destWidth, destHeight, fit = 'cover') {
  const safeSrcW = Math.max(1, Number(srcWidth) || 1);
  const safeSrcH = Math.max(1, Number(srcHeight) || 1);
  const safeDestW = Math.max(1, Number(destWidth) || 1);
  const safeDestH = Math.max(1, Number(destHeight) || 1);

  const srcRatio = safeSrcW / safeSrcH;
  const destRatio = safeDestW / safeDestH;

  if (fit === 'contain') {
    if (srcRatio > destRatio) {
      const drawW = safeDestW;
      const drawH = safeDestW / srcRatio;
      return { sx: 0, sy: 0, sw: safeSrcW, sh: safeSrcH, dx: 0, dy: (safeDestH - drawH) / 2, dw: drawW, dh: drawH };
    }
    const drawH = safeDestH;
    const drawW = safeDestH * srcRatio;
    return { sx: 0, sy: 0, sw: safeSrcW, sh: safeSrcH, dx: (safeDestW - drawW) / 2, dy: 0, dw: drawW, dh: drawH };
  }

  if (srcRatio > destRatio) {
    const cropW = safeSrcH * destRatio;
    return { sx: (safeSrcW - cropW) / 2, sy: 0, sw: cropW, sh: safeSrcH, dx: 0, dy: 0, dw: safeDestW, dh: safeDestH };
  }
  const cropH = safeSrcW / destRatio;
  return { sx: 0, sy: (safeSrcH - cropH) / 2, sw: safeSrcW, sh: cropH, dx: 0, dy: 0, dw: safeDestW, dh: safeDestH };
}

export function editorToCanvasCoords(value, scale) {
  const safeScale = Math.max(0.0001, Number(scale) || 1);
  return Math.round(Number(value) / safeScale);
}

export function canvasToEditorCoords(value, scale) {
  const safeScale = Math.max(0.0001, Number(scale) || 1);
  return Number(value) * safeScale;
}

export async function loadImageForCanvas(src, { crossOrigin = 'anonymous' } = {}) {
  if (!src) throw new Error('Không có đường dẫn hình ảnh.');
  let localUrl;
  if (window.kioskApi) {
    src = boothAssetUrl(src);
    const blob = await desktopFrameBlob(src);
    if (blob) src = localUrl = URL.createObjectURL(blob);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const isDataOrBlob = src.startsWith('data:') || src.startsWith('blob:');
    if (!isDataOrBlob && crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => {
      if (localUrl) URL.revokeObjectURL(localUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (localUrl) URL.revokeObjectURL(localUrl);
      reject(new Error('Không thể tải hình ảnh khung.'));
    };
    img.src = src;
  });
}

export async function inspectPngTransparency(fileOrUrl) {
  const src = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
  try {
    const img = await loadImageForCanvas(src);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    const sampleMax = 512;
    const scale = Math.min(1, sampleMax / Math.max(width, height, 1));
    const sw = Math.max(1, Math.round(width * scale));
    const sh = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { width, height, hasTransparency: true, transparentRatio: 0 };

    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(img, 0, 0, sw, sh);
    const pixels = ctx.getImageData(0, 0, sw, sh).data;

    let transparentPixels = 0;
    const totalPixels = sw * sh;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 250) transparentPixels += 1;
    }

    return {
      width,
      height,
      hasTransparency: transparentPixels > 0,
      transparentRatio: totalPixels > 0 ? transparentPixels / totalPixels : 0,
    };
  } finally {
    if (typeof fileOrUrl !== 'string') URL.revokeObjectURL(src);
  }
}

function drawFilteredPhotoIntoSlot(targetCtx, image, slot, filterDef) {
  const offscreen = document.createElement('canvas');
  offscreen.width = slot.width;
  offscreen.height = slot.height;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return;

  const rect = computeImageFitRect(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    slot.width,
    slot.height,
    slot.fit || 'cover',
  );

  offCtx.fillStyle = '#ffffff';
  offCtx.fillRect(0, 0, slot.width, slot.height);

  if (typeof offCtx.filter === 'string' && filterDef.cssFilter && filterDef.cssFilter !== 'none') {
    offCtx.filter = filterDef.cssFilter;
  }

  offCtx.drawImage(image, rect.sx, rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh);
  offCtx.filter = 'none';

  if (filterDef.tint) {
    offCtx.fillStyle = filterDef.tint;
    offCtx.fillRect(0, 0, slot.width, slot.height);
  }

  if (filterDef.vignette) {
    const grad = offCtx.createRadialGradient(
      slot.width / 2,
      slot.height / 2,
      Math.min(slot.width, slot.height) * 0.25,
      slot.width / 2,
      slot.height / 2,
      Math.max(slot.width, slot.height) * 0.72,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${filterDef.vignette})`);
    offCtx.fillStyle = grad;
    offCtx.fillRect(0, 0, slot.width, slot.height);
  }

  targetCtx.save();
  const cx = slot.x + slot.width / 2;
  const cy = slot.y + slot.height / 2;
  targetCtx.translate(cx, cy);
  if (slot.rotation) {
    targetCtx.rotate((slot.rotation * Math.PI) / 180);
  }
  targetCtx.beginPath();
  targetCtx.rect(-slot.width / 2, -slot.height / 2, slot.width, slot.height);
  targetCtx.clip();
  targetCtx.drawImage(offscreen, -slot.width / 2, -slot.height / 2, slot.width, slot.height);
  targetCtx.restore();
}

export async function composePhotoBoothImage({
  frame,
  photos = [],
  filterId = 'original',
  format = 'image/png',
  quality = 0.95,
  backgroundColor = '#ffffff',
  asBlob = false,
  signal,
}) {
  const layout = normalizeLayoutConfig(
    frame?.layout_config || frame?.layoutConfig,
    frame?.canvas_width || frame?.canvasWidth || 1200,
    frame?.canvas_height || frame?.canvasHeight || 3600,
  );
  const filterDef = getFilterById(filterId);
  const frameUrl = frame?.frame_url || frame?.frameUrl;
  const indices = [...new Set(layout.slots.map((slot) => slot.captureIndex))];
  const [loaded, frameImg] = await Promise.all([
    Promise.all(indices.map(async (index) => {
      const src = photos[index] || photos[index % Math.max(1, photos.length)];
      return [index, src ? await loadImageForCanvas(src) : null];
    })),
    frameUrl ? loadImageForCanvas(frameUrl) : null,
  ]);
  signal?.throwIfAborted();

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvas.width;
  canvas.height = layout.canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể khởi tạo Canvas 2D để ghép ảnh.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const loadedPhotos = new Map(loaded);

  for (const slot of layout.slots) {
    const photoImg = loadedPhotos.get(slot.captureIndex);
    if (!photoImg) continue;
    drawFilteredPhotoIntoSlot(ctx, photoImg, slot, filterDef);
  }

  if (frameImg) {
    ctx.drawImage(frameImg, 0, 0, canvas.width, canvas.height);
  }

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error('Không thể tạo tệp ảnh.')),
      format,
      format === 'image/jpeg' ? quality : undefined,
    );
  });
  signal?.throwIfAborted();
  return {
    ...(asBlob ? { blob } : { dataUrl: await readBlobAsDataUrl(blob) }),
    width: canvas.width,
    height: canvas.height,
    mimeType: format,
  };
}

export function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(blob);
  });
}

export function playShutterSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const duration = 0.08;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const decay = Math.exp((-i / bufferSize) * 14);
      output[i] = (Math.random() * 2 - 1) * decay * 0.35;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;

    noise.connect(filter);
    filter.connect(ctx.destination);
    noise.start();
    noise.onended = () => ctx.close().catch(() => {});
  } catch {
    // ignore
  }
}

export function createSamplePreviewPhoto(index = 0) {
  const palettes = [
    ['#1d5c3a', '#d4af37', 'SHOT 01'],
    ['#1b4d5c', '#e5c45a', 'SHOT 02'],
    ['#3d2838', '#d4af37', 'SHOT 03'],
    ['#2a4a2f', '#fce883', 'SHOT 04'],
    ['#1e3a34', '#d4af37', 'SHOT 05'],
    ['#383320', '#e5c45a', 'SHOT 06'],
  ];
  const [bg, accent, label] = palettes[index % palettes.length];
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 800, 600);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 752, 552);
  ctx.beginPath();
  ctx.arc(400, 260, 88, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = 'bold 42px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 400, 420);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px Segoe UI, sans-serif';
  ctx.fillText('MYFCam Desktop Preview', 400, 465);
  return canvas.toDataURL('image/png');
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function clampPositiveInt(value, fallback, min, max) {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(max, Math.max(min, num));
}

function clampNumber(value, min, max) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

