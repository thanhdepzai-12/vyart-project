import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/UI';
import {
  canvasToEditorCoords,
  composePhotoBoothImage,
  createSamplePreviewPhoto,
  editorToCanvasCoords,
  normalizeLayoutConfig,
} from '../../photobooth/composer';

const BASE_STAGE_MAX_HEIGHT = 600;
const BASE_STAGE_MAX_WIDTH = 520;

export function buildDefaultSlots(canvasWidth, canvasHeight, count = 4) {
  const padX = Math.round(canvasWidth * 0.08);
  const padTop = Math.round(canvasHeight * 0.04);
  const padBottom = Math.round(canvasHeight * 0.12);
  const gap = Math.round(canvasHeight * 0.025);
  const slotWidth = Math.max(80, canvasWidth - padX * 2);
  const availHeight = Math.max(200, canvasHeight - padTop - padBottom - gap * (count - 1));
  const slotHeight = Math.max(60, Math.floor(availHeight / count));

  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    captureIndex: idx,
    x: padX,
    y: padTop + idx * (slotHeight + gap),
    width: slotWidth,
    height: slotHeight,
    rotation: 0,
    fit: 'cover',
  }));
}

export default function FrameEditorCanvas({
  framePreviewUrl,
  layoutConfig,
  onChange,
  transparencyWarning = false,
}) {
  const normalized = useMemo(
    () => normalizeLayoutConfig(layoutConfig, layoutConfig?.canvas?.width || 1200, layoutConfig?.canvas?.height || 3600),
    [layoutConfig],
  );

  const { width: canvasWidth, height: canvasHeight } = normalized.canvas;
  const slots = normalized.slots;

  const [selectedId, setSelectedId] = useState(slots[0]?.id ?? null);
  const [zoom, setZoom] = useState(1);
  const [samplePreviewMode, setSamplePreviewMode] = useState(false);
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('');
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleError, setSampleError] = useState('');

  const dragRef = useRef(null);

  useEffect(() => {
    if (slots.length > 0 && !slots.some((slot) => slot.id === selectedId)) {
      setSelectedId(slots[0].id);
    } else if (slots.length === 0) {
      setSelectedId(null);
    }
  }, [slots, selectedId]);

  // Base fit scale so the entire PNG fits comfortably inside the editor viewport at 100% zoom
  const baseScale = useMemo(() => {
    const scaleW = BASE_STAGE_MAX_WIDTH / Math.max(1, canvasWidth);
    const scaleH = BASE_STAGE_MAX_HEIGHT / Math.max(1, canvasHeight);
    return Math.min(scaleW, scaleH, 1);
  }, [canvasWidth, canvasHeight]);

  const effectiveScale = baseScale * zoom;
  const stageWidth = Math.max(120, Math.round(canvasToEditorCoords(canvasWidth, effectiveScale)));
  const stageHeight = Math.max(120, Math.round(canvasToEditorCoords(canvasHeight, effectiveScale)));

  const selectedSlot = useMemo(
    () => slots.find((slot) => slot.id === selectedId) || null,
    [slots, selectedId],
  );

  function commitSlots(nextSlots) {
    const maxCapture = nextSlots.reduce((max, s) => Math.max(max, Number(s.captureIndex || 0)), -1);
    onChange({
      canvas: { width: canvasWidth, height: canvasHeight },
      photoCount: Math.max(1, maxCapture + 1),
      slots: nextSlots,
    });
  }

  function updateSlot(id, patch) {
    commitSlots(
      slots.map((slot) => {
        if (slot.id !== id) return slot;
        return {
          ...slot,
          ...patch,
          x: Math.round(Number(patch.x ?? slot.x)),
          y: Math.round(Number(patch.y ?? slot.y)),
          width: Math.max(20, Math.round(Number(patch.width ?? slot.width))),
          height: Math.max(20, Math.round(Number(patch.height ?? slot.height))),
          rotation: Math.max(-360, Math.min(360, Number(patch.rotation ?? slot.rotation) || 0)),
          captureIndex: Math.max(0, Math.floor(Number(patch.captureIndex ?? slot.captureIndex) || 0)),
        };
      }),
    );
  }

  function addSlot() {
    const nextId = slots.reduce((max, s) => Math.max(max, Number(s.id || 0)), 0) + 1;
    const nextCapture =
      slots.length > 0 ? Math.max(...slots.map((s) => s.captureIndex)) + 1 : 0;
    const defaultW = Math.round(canvasWidth * 0.72);
    const defaultH = Math.round(Math.min(canvasHeight * 0.24, defaultW * 0.75));
    const offset = (slots.length % 5) * 40;
    const newSlot = {
      id: nextId,
      captureIndex: nextCapture,
      x: Math.max(0, Math.round((canvasWidth - defaultW) / 2) + offset),
      y: Math.max(0, Math.round(canvasHeight * 0.08) + offset),
      width: Math.max(60, defaultW),
      height: Math.max(60, defaultH),
      rotation: 0,
      fit: 'cover',
    };
    commitSlots([...slots, newSlot]);
    setSelectedId(nextId);
  }

  function duplicateSelected() {
    if (!selectedSlot) return;
    const nextId = slots.reduce((max, s) => Math.max(max, Number(s.id || 0)), 0) + 1;
    const nextCapture = Math.max(...slots.map((s) => s.captureIndex)) + 1;
    const copy = {
      ...selectedSlot,
      id: nextId,
      captureIndex: nextCapture,
      x: Math.min(canvasWidth - 40, selectedSlot.x + 30),
      y: Math.min(canvasHeight - 40, selectedSlot.y + 30),
    };
    commitSlots([...slots, copy]);
    setSelectedId(nextId);
  }

  function removeSelected() {
    if (!selectedSlot) return;
    const remaining = slots.filter((slot) => slot.id !== selectedSlot.id);
    commitSlots(remaining);
    setSelectedId(remaining[0]?.id ?? null);
  }

  function resetLayout() {
    const fresh = buildDefaultSlots(canvasWidth, canvasHeight, 4);
    commitSlots(fresh);
    setSelectedId(fresh[0]?.id ?? null);
  }

  const pointerHandlersRef = useRef({ move: null, up: null });
  const handleWindowPointerMove = useRef((event) => pointerHandlersRef.current.move?.(event));
  const handleWindowPointerUp = useRef((event) => pointerHandlersRef.current.up?.(event));

  // Pointer drag & resize handling
  function beginPointerAction(event, slot, mode) {
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(slot.id);
    dragRef.current = {
      mode,
      slotId: slot.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origin: { ...slot },
    };
    window.addEventListener('pointermove', handleWindowPointerMove.current);
    window.addEventListener('pointerup', handleWindowPointerUp.current);
  }

  function onPointerMove(event) {
    const drag = dragRef.current;
    if (!drag) return;
    const dxCanvas = editorToCanvasCoords(event.clientX - drag.startClientX, effectiveScale);
    const dyCanvas = editorToCanvasCoords(event.clientY - drag.startClientY, effectiveScale);
    const o = drag.origin;

    if (drag.mode === 'move') {
      updateSlot(drag.slotId, {
        x: o.x + dxCanvas,
        y: o.y + dyCanvas,
      });
    } else if (drag.mode === 'se') {
      updateSlot(drag.slotId, {
        width: Math.max(20, o.width + dxCanvas),
        height: Math.max(20, o.height + dyCanvas),
      });
    } else if (drag.mode === 'sw') {
      const nextW = Math.max(20, o.width - dxCanvas);
      updateSlot(drag.slotId, {
        x: o.x + (o.width - nextW),
        width: nextW,
        height: Math.max(20, o.height + dyCanvas),
      });
    } else if (drag.mode === 'ne') {
      const nextH = Math.max(20, o.height - dyCanvas);
      updateSlot(drag.slotId, {
        y: o.y + (o.height - nextH),
        width: Math.max(20, o.width + dxCanvas),
        height: nextH,
      });
    } else if (drag.mode === 'nw') {
      const nextW = Math.max(20, o.width - dxCanvas);
      const nextH = Math.max(20, o.height - dyCanvas);
      updateSlot(drag.slotId, {
        x: o.x + (o.width - nextW),
        y: o.y + (o.height - nextH),
        width: nextW,
        height: nextH,
      });
    }
  }

  function onPointerUp() {
    dragRef.current = null;
    window.removeEventListener('pointermove', handleWindowPointerMove.current);
    window.removeEventListener('pointerup', handleWindowPointerUp.current);
  }

  pointerHandlersRef.current.move = onPointerMove;
  pointerHandlersRef.current.up = onPointerUp;

  useEffect(() => {
    const moveListener = handleWindowPointerMove.current;
    const upListener = handleWindowPointerUp.current;
    return () => {
      window.removeEventListener('pointermove', moveListener);
      window.removeEventListener('pointerup', upListener);
    };
  }, []);

  function handleSlotKeyDown(event, slot) {
    const step = event.shiftKey ? 10 : 1;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      updateSlot(slot.id, { x: slot.x - step });
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      updateSlot(slot.id, { x: slot.x + step });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      updateSlot(slot.id, { y: slot.y - step });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      updateSlot(slot.id, { y: slot.y + step });
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSelected();
    }
  }

  // Generate sample composed preview on demand
  async function handleToggleSamplePreview() {
    if (samplePreviewMode) {
      setSamplePreviewMode(false);
      return;
    }
    setSamplePreviewMode(true);
    setSampleBusy(true);
    setSampleError('');
    try {
      const sampleCount = Math.max(1, normalized.photoCount);
      const samplePhotos = Array.from({ length: sampleCount }, (_, idx) =>
        createSamplePreviewPhoto(idx),
      );
      const composed = await composePhotoBoothImage({
        frame: {
          frame_url: framePreviewUrl,
          canvas_width: canvasWidth,
          canvas_height: canvasHeight,
          layout_config: normalized,
        },
        photos: samplePhotos,
        filterId: 'original',
        format: 'image/png',
      });
      setSamplePreviewUrl(composed.dataUrl);
    } catch (err) {
      setSampleError(err.message || 'Không thể tạo ảnh ghép mẫu.');
    } finally {
      setSampleBusy(false);
    }
  }

  return (
    <div className="pbe-editor">
      <div className="pbe-toolbar">
        <div className="pbe-toolbar-group">
          <button type="button" className="dash-button primary" onClick={addSlot}>
            <Icon name="plus" /> Thêm ô ảnh
          </button>
          <button
            type="button"
            className="dash-button secondary"
            disabled={!selectedSlot}
            onClick={duplicateSelected}
          >
            <Icon name="copy" /> Nhân bản ô
          </button>
          <button
            type="button"
            className="dash-button danger"
            disabled={!selectedSlot}
            onClick={removeSelected}
          >
            <Icon name="trash" /> Xóa ô
          </button>
          <button type="button" className="dash-button secondary" onClick={resetLayout}>
            <Icon name="rotate-left" /> Đặt lại bố cục
          </button>
        </div>

        <div className="pbe-toolbar-group">
          <button
            type="button"
            className="dash-button secondary"
            aria-label="Thu nhỏ khung"
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
          >
            <Icon name="magnifying-glass-minus" />
          </button>
          <span className="pbe-zoom-readout">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="dash-button secondary"
            aria-label="Phóng to khung"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
          >
            <Icon name="magnifying-glass-plus" />
          </button>
          <button
            type="button"
            className={`dash-button ${samplePreviewMode ? 'primary' : 'secondary'}`}
            onClick={handleToggleSamplePreview}
          >
            <Icon name="eye" /> {samplePreviewMode ? 'Quay lại chỉnh ô' : 'Thử ghép ảnh mẫu'}
          </button>
        </div>
      </div>

      {transparencyWarning && (
        <div className="pbe-warning-box" role="alert">
          <Icon name="triangle-exclamation" />
          <span>
            Cảnh báo: Tệp PNG khung ảnh không có vùng trong suốt (alpha channel). Khi ghép ảnh, lớp
            khung sẽ che kín ảnh chụp của khách hàng.
          </span>
        </div>
      )}

      <div className="pbe-workspace">
        {/* Visual Stage */}
        <div className="pbe-stage-viewport">
          <div className="pbe-stage-meta">
            <span>
              Kích thước gốc: <strong>{canvasWidth} × {canvasHeight} px</strong>
            </span>
            <span>
              Số ảnh cần chụp: <strong>{normalized.photoCount}</strong> ({slots.length} ô)
            </span>
          </div>

          {samplePreviewMode ? (
            <div className="pbe-sample-box">
              {sampleBusy ? (
                <p className="muted-text">Đang ghép ảnh mẫu ở độ phân giải gốc...</p>
              ) : sampleError ? (
                <p className="pbe-error-text">{sampleError}</p>
              ) : (
                <img
                  src={samplePreviewUrl}
                  alt="Xem trước ghép ảnh mẫu"
                  style={{ width: stageWidth, height: stageHeight }}
                  className="pbe-sample-img"
                />
              )}
            </div>
          ) : (
            <div
              className="pbe-canvas-stage"
              style={{ width: stageWidth, height: stageHeight }}
              aria-label="Vùng chỉnh sửa bố cục khung ảnh"
            >
              {/* Slot rectangles underneath frame overlay */}
              {slots.map((slot, index) => {
                const isSelected = slot.id === selectedId;
                const left = canvasToEditorCoords(slot.x, effectiveScale);
                const top = canvasToEditorCoords(slot.y, effectiveScale);
                const width = canvasToEditorCoords(slot.width, effectiveScale);
                const height = canvasToEditorCoords(slot.height, effectiveScale);

                return (
                  <div
                    key={slot.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Ô ảnh ${index + 1}, ảnh chụp thứ ${slot.captureIndex + 1}`}
                    className={`pbe-slot-box ${isSelected ? 'selected' : ''}`}
                    style={{
                      left,
                      top,
                      width,
                      height,
                      transform: slot.rotation ? `rotate(${slot.rotation}deg)` : undefined,
                    }}
                    onPointerDown={(e) => beginPointerAction(e, slot, 'move')}
                    onKeyDown={(e) => handleSlotKeyDown(e, slot)}
                  >
                    <span className="pbe-slot-badge">
                      #{index + 1} · Ảnh {slot.captureIndex + 1}
                    </span>
                    <span className="pbe-slot-dims">
                      {slot.width}×{slot.height}
                    </span>
                    {isSelected && (
                      <>
                        <span
                          className="pbe-handle pbe-handle-nw"
                          onPointerDown={(e) => beginPointerAction(e, slot, 'nw')}
                        />
                        <span
                          className="pbe-handle pbe-handle-ne"
                          onPointerDown={(e) => beginPointerAction(e, slot, 'ne')}
                        />
                        <span
                          className="pbe-handle pbe-handle-sw"
                          onPointerDown={(e) => beginPointerAction(e, slot, 'sw')}
                        />
                        <span
                          className="pbe-handle pbe-handle-se"
                          onPointerDown={(e) => beginPointerAction(e, slot, 'se')}
                        />
                      </>
                    )}
                  </div>
                );
              })}

              {/* Transparent PNG Frame Preview on top (pointer-events: none so slots stay draggable) */}
              {framePreviewUrl && (
                <img
                  src={framePreviewUrl}
                  alt="Lớp khung PNG"
                  className="pbe-frame-overlay"
                  draggable={false}
                />
              )}
            </div>
          )}
        </div>

        {/* Numeric Inspector Panel */}
        <aside className="pbe-inspector">
          <h4>Danh sách ô ảnh ({slots.length})</h4>
          <div className="pbe-slot-list">
            {slots.length === 0 ? (
              <p className="muted-text">Bấm &ldquo;Thêm ô ảnh&rdquo; để bắt đầu thiết kế bố cục.</p>
            ) : (
              slots.map((slot, index) => (
                <button
                  key={slot.id}
                  type="button"
                  className={`pbe-slot-item ${slot.id === selectedId ? 'active' : ''}`}
                  onClick={() => setSelectedId(slot.id)}
                >
                  <span>
                    Ô #{index + 1} (Ảnh chụp {slot.captureIndex + 1})
                  </span>
                  <small>
                    {slot.x}, {slot.y} · {slot.width}×{slot.height}
                  </small>
                </button>
              ))
            )}
          </div>

          {selectedSlot && (
            <div className="pbe-slot-fields">
              <h4>Tọa độ ô đang chọn</h4>
              <div className="pbe-field-grid">
                <label className="pbe-field">
                  <span>Tọa độ X (px)</span>
                  <input
                    type="number"
                    value={selectedSlot.x}
                    onChange={(e) => updateSlot(selectedSlot.id, { x: Number(e.target.value) })}
                  />
                </label>
                <label className="pbe-field">
                  <span>Tọa độ Y (px)</span>
                  <input
                    type="number"
                    value={selectedSlot.y}
                    onChange={(e) => updateSlot(selectedSlot.id, { y: Number(e.target.value) })}
                  />
                </label>
                <label className="pbe-field">
                  <span>Chiều rộng (px)</span>
                  <input
                    type="number"
                    min="20"
                    value={selectedSlot.width}
                    onChange={(e) => updateSlot(selectedSlot.id, { width: Number(e.target.value) })}
                  />
                </label>
                <label className="pbe-field">
                  <span>Chiều cao (px)</span>
                  <input
                    type="number"
                    min="20"
                    value={selectedSlot.height}
                    onChange={(e) =>
                      updateSlot(selectedSlot.id, { height: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="pbe-field">
                  <span>Góc xoay (°)</span>
                  <input
                    type="number"
                    min="-360"
                    max="360"
                    value={selectedSlot.rotation}
                    onChange={(e) =>
                      updateSlot(selectedSlot.id, { rotation: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="pbe-field">
                  <span>Thứ tự ảnh chụp (0-based)</span>
                  <input
                    type="number"
                    min="0"
                    max="15"
                    value={selectedSlot.captureIndex}
                    onChange={(e) =>
                      updateSlot(selectedSlot.id, { captureIndex: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label className="pbe-field pbe-field-full">
                <span>Cách lấp đầy ô ảnh</span>
                <select
                  value={selectedSlot.fit || 'cover'}
                  onChange={(e) => updateSlot(selectedSlot.id, { fit: e.target.value })}
                >
                  <option value="cover">Cover (Cắt vừa khít, không méo)</option>
                  <option value="contain">Contain (Giữ trọn khung hình)</option>
                </select>
              </label>
              <p className="pbe-hint">
                Mẹo: Kéo thả ô trực tiếp trên khung hoặc dùng phím mũi tên (giữ Shift để dịch 10px).
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
