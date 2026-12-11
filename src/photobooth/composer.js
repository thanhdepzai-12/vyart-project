/**
 * Photo Booth filter definitions, layout normalization, and Canvas image composer.
 * All image processing runs client-side before optional upload to Cloudflare R2.
 */

export const PHOTOBOOTH_FILTERS = [
  {
    id: 'original',
    label: 'Màu gốc',
    cssFilter: 'none',
    tint: null,
  },
  {
    id: 'bw',
    label: 'Đen trắng',
    cssFilter: 'grayscale(100%) contrast(1.08)',
    tint: null,
  },
  {
    id: 'vintage',
    label: 'Hoài cổ',
    cssFilter: 'sepia(35%) contrast(1.08) brightness(0.96) saturate(0.85)',
    tint: 'rgba(182, 138, 82, 0.12)',
  },
  {
    id: 'warm',
    label: 'Tông ấm',
    cssFilter: 'saturate(1.18) brightness(1.03) sepia(18%)',
    tint: 'rgba(255, 178, 92, 0.1)',
  },
  {
    id: 'cool',
    label: 'Tông lạnh',
    cssFilter: 'saturate(1.05) contrast(1.04) hue-rotate(-10deg) brightness(1.02)',
    tint: 'rgba(92, 165, 235, 0.12)',
  },
  {
    id: 'sepia',
    label: 'Nâu cổ điển',
    cssFilter: 'sepia(82%) contrast(1.04) brightness(0.97)',
    tint: 'rgba(130, 88, 42, 0.08)',
  },
  {
    id: 'film',
    label: 'Màu phim',
    cssFilter: 'contrast(1.14) saturate(0.92) brightness(0.98) sepia(12%)',
    tint: 'rgba(24, 52, 42, 0.1)',
    vignette: 0.22,
  },
  {
    id: 'soft-pink',
    label: 'Hồng nhẹ',
    cssFilter: 'brightness(1.05) contrast(0.96) saturate(1.1)',
    tint: 'rgba(255, 175, 205, 0.18)',
  },
];

export const COUNTDOWN_OPTIONS = [0, 3, 5, 10];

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

/**
 * Compute source crop rectangle for cover/contain placement without stretching.
 */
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
      return {
        sx: 0,
        sy: 0,
        sw: safeSrcW,
        sh: safeSrcH,
        dx: 0,
        dy: (safeDestH - drawH) / 2,
        dw: drawW,
        dh: drawH,
      };
    }
    const drawH = safeDestH;
    const drawW = safeDestH * srcRatio;
    return {
      sx: 0,
      sy: 0,
      sw: safeSrcW,
      sh: safeSrcH,
      dx: (safeDestW - drawW) / 2,
      dy: 0,
      dw: drawW,
      dh: drawH,
    };
  }

  // Default: cover (center-crop to match target slot aspect ratio with zero distortion)
  if (srcRatio > destRatio) {
    const cropW = safeSrcH * destRatio;
    return {
      sx: (safeSrcW - cropW) / 2,
      sy: 0,
      sw: cropW,
      sh: safeSrcH,
      dx: 0,
      dy: 0,
      dw: safeDestW,
      dh: safeDestH,
    };
  }

  const cropH = safeSrcW / destRatio;
  return {
    sx: 0,
    sy: (safeSrcH - cropH) / 2,
    sw: safeSrcW,
    sh: cropH,
    dx: 0,
    dy: 0,
    dw: safeDestW,
    dh: safeDestH,
  };
}

/**
 * Convert coordinates between visual editor space and original canvas resolution.
 */
export function editorToCanvasCoords(value, scale) {
  const safeScale = Math.max(0.0001, Number(scale) || 1);
  return Math.round(Number(value) / safeScale);
}

export function canvasToEditorCoords(value, scale) {
  const safeScale = Math.max(0.0001, Number(scale) || 1);
  return Number(value) * safeScale;
}

/**
 * Load an image with CORS enabled so Canvas export does not throw a SecurityError.
 */
export function loadImageForCanvas(src, { crossOrigin = 'anonymous' } = {}) {
  return new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error('Không có đường dẫn hình ảnh.'));
      return;
    }
    const img = new Image();
    const isDataOrBlob = src.startsWith('data:') || src.startsWith('blob:');
    if (!isDataOrBlob && crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'Không thể tải hình ảnh khung (có thể do lỗi mạng hoặc cấu hình CORS từ máy chủ lưu trữ).',
        ),
      );
    img.src = src;
  });
}

/**
 * Inspect PNG alpha channel in browser to warn Admin when a frame has no transparent cutout.
 */
export async function inspectPngTransparency(fileOrUrl) {
  const src =
    typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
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
    if (!ctx) {
      return { width, height, hasTransparency: true, transparentRatio: 0 };
    }
    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(img, 0, 0, sw, sh);
    const pixels = ctx.getImageData(0, 0, sw, sh).data;

    let transparentPixels = 0;
    const totalPixels = sw * sh;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 250) {
        transparentPixels += 1;
      }
    }

    return {
      width,
      height,
      hasTransparency: transparentPixels > 0,
      transparentRatio: totalPixels > 0 ? transparentPixels / totalPixels : 0,
    };
  } finally {
    if (typeof fileOrUrl !== 'string') {
      URL.revokeObjectURL(src);
    }
  }
}

/**
 * Apply pixel-level filter fallback for environments without ctx.filter support.
 */
function applyPixelFallbackFilter(ctx, width, height, filterId) {
  if (filterId === 'original') return;
  try {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      if (filterId === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = clampByte((lum - 128) * 1.08 + 128);
      } else if (filterId === 'sepia' || filterId === 'vintage') {
        const mix = filterId === 'sepia' ? 0.82 : 0.35;
        const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
        r = clampByte(r * (1 - mix) + sr * mix);
        g = clampByte(g * (1 - mix) + sg * mix);
        b = clampByte(b * (1 - mix) + sb * mix);
      } else if (filterId === 'warm') {
        r = clampByte(r * 1.08 + 8);
        g = clampByte(g * 1.02 + 2);
        b = clampByte(b * 0.92);
      } else if (filterId === 'cool') {
        r = clampByte(r * 0.93);
        g = clampByte(g * 1.01);
        b = clampByte(b * 1.1 + 6);
      } else if (filterId === 'film') {
        r = clampByte((r - 128) * 1.12 + 126);
        g = clampByte((g - 128) * 1.1 + 128);
        b = clampByte((b - 128) * 1.08 + 124);
      } else if (filterId === 'soft-pink') {
        r = clampByte(r * 1.06 + 10);
        g = clampByte(g * 0.99 + 4);
        b = clampByte(b * 1.04 + 8);
      }

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    ctx.putImageData(imageData, 0, 0);
  } catch {
    // Ignore pixel fallback errors if canvas is tainted or restricted.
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

  offCtx.fillStyle = '#050907';
  offCtx.fillRect(0, 0, slot.width, slot.height);

  const supportsCtxFilter = typeof offCtx.filter === 'string';
  if (supportsCtxFilter && filterDef.cssFilter && filterDef.cssFilter !== 'none') {
    offCtx.filter = filterDef.cssFilter;
  }

  offCtx.drawImage(image, rect.sx, rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh);
  offCtx.filter = 'none';

  if (!supportsCtxFilter && filterDef.id !== 'original') {
    applyPixelFallbackFilter(offCtx, slot.width, slot.height, filterDef.id);
  }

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

function drawEmptySlotPlaceholder(targetCtx, slot, isTarget) {
  targetCtx.save();
  const cx = slot.x + slot.width / 2;
  const cy = slot.y + slot.height / 2;
  targetCtx.translate(cx, cy);
  if (slot.rotation) {
    targetCtx.rotate((slot.rotation * Math.PI) / 180);
  }
  const halfW = slot.width / 2;
  const halfH = slot.height / 2;
  targetCtx.beginPath();
  targetCtx.rect(-halfW, -halfH, slot.width, slot.height);
  targetCtx.clip();

  // Subtle dark forest-emerald backdrop inside empty window
  targetCtx.fillStyle = isTarget ? '#162b22' : '#0c1813';
  targetCtx.fillRect(-halfW, -halfH, slot.width, slot.height);

  // Inner dashed guide border
  const inset = Math.max(10, Math.round(Math.min(slot.width, slot.height) * 0.04));
  targetCtx.strokeStyle = isTarget ? 'rgba(232, 240, 236, 0.9)' : 'rgba(216, 224, 220, 0.36)';
  targetCtx.lineWidth = Math.max(3, Math.round(Math.min(slot.width, slot.height) * 0.008));
  if (typeof targetCtx.setLineDash === 'function') {
    targetCtx.setLineDash([inset * 1.1, inset * 0.8]);
  }
  if (typeof targetCtx.strokeRect === 'function') {
    targetCtx.strokeRect(
      -halfW + inset,
      -halfH + inset,
      slot.width - inset * 2,
      slot.height - inset * 2,
    );
  }
  if (typeof targetCtx.setLineDash === 'function') {
    targetCtx.setLineDash([]);
  }

  // Center circular slot number badge
  const badgeR = Math.max(36, Math.round(Math.min(slot.width, slot.height) * 0.13));
  if (typeof targetCtx.arc === 'function') {
    targetCtx.beginPath();
    targetCtx.arc(0, -badgeR * 0.25, badgeR, 0, Math.PI * 2);
    targetCtx.fillStyle = isTarget ? 'rgba(232, 240, 236, 0.2)' : 'rgba(255, 255, 255, 0.07)';
    if (typeof targetCtx.fill === 'function') targetCtx.fill();
    targetCtx.strokeStyle = isTarget ? '#ffffff' : 'rgba(216, 224, 220, 0.5)';
    targetCtx.lineWidth = Math.max(2, Math.round(badgeR * 0.06));
    if (typeof targetCtx.stroke === 'function') targetCtx.stroke();
  }

  if (typeof targetCtx.fillText === 'function') {
    targetCtx.fillStyle = isTarget ? '#ffffff' : '#d8e0dc';
    targetCtx.font = `700 ${Math.round(badgeR * 0.95)}px "Segoe UI", sans-serif`;
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(String(slot.captureIndex + 1), 0, -badgeR * 0.22);

    targetCtx.fillStyle = isTarget ? 'rgba(255, 255, 255, 0.92)' : 'rgba(216, 224, 220, 0.72)';
    targetCtx.font = `600 ${Math.max(18, Math.round(badgeR * 0.42))}px "Segoe UI", sans-serif`;
    targetCtx.fillText(isTarget ? 'Bấm ảnh để điền' : `Ô #${slot.captureIndex + 1}`, 0, badgeR * 1.25);
  }

  targetCtx.restore();
}

/**
 * Compose captured photos + filter + transparent PNG overlay at the frame's original resolution.
 */
export async function composePhotoBoothImage({
  frame,
  photos = [],
  filterId = 'original',
  format = 'image/png',
  quality = 0.95,
  backgroundColor = '#050907',
  showEmptyPlaceholders = false,
  highlightSlotIndex = -1,
}) {
  const layout = normalizeLayoutConfig(
    frame?.layout_config || frame?.layoutConfig,
    frame?.canvas_width || frame?.canvasWidth || 1200,
    frame?.canvas_height || frame?.canvasHeight || 3600,
  );
  const filterDef = getFilterById(filterId);

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvas.width;
  canvas.height = layout.canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D để ghép ảnh.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Load unique captured photo sources first
  const loadedPhotos = new Map();
  await Promise.all(
    layout.slots.map(async (slot) => {
      const src = photos[slot.captureIndex];
      if (!src || loadedPhotos.has(slot.captureIndex)) return;
      const img = await loadImageForCanvas(src);
      loadedPhotos.set(slot.captureIndex, img);
    }),
  );

  // Draw photos (or empty numbered placeholders) into configured slots
  for (const slot of layout.slots) {
    const photoImg = loadedPhotos.get(slot.captureIndex);
    if (!photoImg) {
      if (showEmptyPlaceholders) {
        drawEmptySlotPlaceholder(ctx, slot, slot.captureIndex === highlightSlotIndex);
      }
      continue;
    }
    drawFilteredPhotoIntoSlot(ctx, photoImg, slot, filterDef);
  }

  // Draw PNG frame overlay on top
  const frameUrl = frame?.frame_url || frame?.frameUrl;
  if (frameUrl) {
    const frameImg = await loadImageForCanvas(frameUrl, { crossOrigin: 'anonymous' });
    ctx.drawImage(frameImg, 0, 0, canvas.width, canvas.height);
  }

  let dataUrl;
  let blob;
  try {
    dataUrl = canvas.toDataURL(format, format === 'image/jpeg' ? quality : undefined);
    blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(new Error('Không thể xuất tệp ảnh từ Canvas.'));
            return;
          }
          resolve(result);
        },
        format,
        format === 'image/jpeg' ? quality : undefined,
      );
    });
  } catch (error) {
    if (error?.name === 'SecurityError') {
      throw new Error(
        'Không thể xuất ảnh do lỗi bảo mật CORS của khung ảnh. Vui lòng kiểm tra cấu hình CORS trên Cloudflare R2.',
      );
    }
    throw error;
  }

  return {
    dataUrl,
    blob,
    width: canvas.width,
    height: canvas.height,
    mimeType: format,
  };
}

/**
 * Play a subtle synthetic shutter click via Web Audio API (no external mp3 required).
 */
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
    noise.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio context autoplay restrictions silently.
  }
}

/**
 * Generate a crisp synthetic sample photo data URL for Admin Frame Editor live preview.
 */
export function createSamplePreviewPhoto(index = 0) {
  const palettes = [
    ['#1d352a', '#d4af37', 'SHOT 01'],
    ['#1a2b34', '#e5c45a', 'SHOT 02'],
    ['#2b1e24', '#d4af37', 'SHOT 03'],
    ['#232c1f', '#fce883', 'SHOT 04'],
    ['#1b2421', '#d4af37', 'SHOT 05'],
    ['#2a261b', '#e5c45a', 'SHOT 06'],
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
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = 'bold 42px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 400, 420);
  ctx.fillStyle = '#e8e8e8';
  ctx.font = '24px Segoe UI, sans-serif';
  ctx.fillText('MYFCam Sample Preview', 400, 465);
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

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}
