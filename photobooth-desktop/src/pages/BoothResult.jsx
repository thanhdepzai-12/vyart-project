import { useEffect, useMemo, useRef, useState } from 'react';
import SvgIcon from '../components/SvgIcon';
import BoothHeader from '../components/BoothHeader';
import { boothAssetUrl, downloadResultPhoto } from '../preview/client';
import { revealTrayPhoto } from '../../../../src/photobooth/photoTray';
import {
  PHOTOBOOTH_FILTERS,
  composePhotoBoothImage,
  getFilterById,
  getRequiredPhotoCount,
  normalizeLayoutConfig,
  readBlobAsDataUrl,
} from '../utils/composer';

export default function BoothResult({
  frames,
  categories,
  initialFrame,
  photos,
  initialFilterId = 'original',
  isFullscreen,
  onToggleFullscreen,
  onRetake,
  onNewSession,
  onPhotoSaved,
  paidSession,
  station,
}) {
  const visibleFrames = useMemo(
    () => frames.filter((frame) => frame.visible !== false && (paidSession
      ? getRequiredPhotoCount(frame) <= photos.length
      : getRequiredPhotoCount(frame) === photos.length)),
    [frames, photos.length, paidSession],
  );

  const [selectedFrameKey, setSelectedFrameKey] = useState(initialFrame?.frameKey);
  const selectedFrame = visibleFrames.find((frame) => frame.frameKey === selectedFrameKey) || visibleFrames[0] || null;
  const [filterId, setFilterId] = useState(initialFilterId);
  const activeFilter = getFilterById(filterId);
  const [format, setFormat] = useState('image/png');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const slotCount = selectedFrame ? getRequiredPhotoCount(selectedFrame) : photos.length;
  const [selection, setSelection] = useState(() => photos.slice(0, slotCount).map((_, index) => index));
  const assignments = useMemo(
    () => Array.from({ length: slotCount }, (_, index) => selection[index] ?? null),
    [slotCount, selection],
  );
  const [trayCollapsed, setTrayCollapsed] = useState(false);
  const pickTrayRef = useRef(null);
  const [revealedPhoto, setRevealedPhoto] = useState(null);
  useEffect(() => {
    if (revealedPhoto) revealTrayPhoto(pickTrayRef.current, revealedPhoto.index);
  }, [revealedPhoto]);
  const assignedPhotos = useMemo(() => assignments.map((index) => photos[index] ?? null), [assignments, photos]);
  const allSlotsFilled = assignments.every((index) => index !== null);
  const frameLayout = selectedFrame && normalizeLayoutConfig(
    selectedFrame.layout_config || selectedFrame.layoutConfig,
    selectedFrame.canvas_width,
    selectedFrame.canvas_height,
  );

  const [composed, setComposed] = useState(null);
  const [composing, setComposing] = useState(Boolean(selectedFrame && photos?.length));
  const [previewUrl, setPreviewUrl] = useState('');
  const [composeError, setComposeError] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedResult, setSavedResult] = useState(null);
  const [saveError, setSaveError] = useState('');
  const finishPending = useRef(false);
  const downloadedResult = useRef(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState('');

  // Re-compose live preview whenever frame, filter, format, or photos change
  useEffect(() => {
    if (!selectedFrame || !photos?.length) {
      setComposed(null);
      setComposing(false);
      return undefined;
    }
    const controller = new AbortController();

    setComposing(true);
    setComposeError('');
    if (!paidSession) setSavedResult(null);
    setSaveError('');

    const timer = setTimeout(async () => {
      try {
        const res = await composePhotoBoothImage({
          frame: selectedFrame,
          photos: assignedPhotos,
          filterId,
          format,
          asBlob: true,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setComposed({ ...res, uploadId: window.crypto.randomUUID() });
      } catch (error) {
        if (!controller.signal.aborted) {
          setComposed(null);
          setComposeError(error?.message || 'Không thể ghép khung ảnh.');
        }
      } finally {
        if (!controller.signal.aborted) setComposing(false);
      }
    }, 90);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedFrame, photos.length, assignedPhotos, filterId, format, paidSession]);

  useEffect(() => {
    if (!composed?.blob) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(composed.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [composed]);

  const filteredFrames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleFrames.filter((frame) => {
      if (selectedCategory !== 'all') {
        if (selectedCategory === '__custom__' && frame.source !== 'custom') return false;
        if (selectedCategory !== '__custom__' && frame.categoryKey !== selectedCategory) return false;
      }
      if (q) {
        const hay = `${frame.name || ''} ${frame.description || ''} ${frame.category?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleFrames, search, selectedCategory]);

  async function masterDataUrl() {
    const master = composed.blob.type === 'image/png' ? composed : await composePhotoBoothImage({
      frame: selectedFrame, photos: assignedPhotos, filterId, format: 'image/png', asBlob: true,
    });
    return readBlobAsDataUrl(master.blob);
  }

  async function handleSaveAndGenerateQr() {
    if (saving || (!paidSession && (!allSlotsFilled || !composed?.blob || composing))) return;
    setSaving(true);
    setSaveError('');
    try {
      const dataUrl = allSlotsFilled && composed?.blob && !composing ? await masterDataUrl() : null;
      const res = paidSession
        ? { ok: true, ...(await paidSession.share(dataUrl)) }
        : await window.boothApi.saveComposedPhoto({
            dataUrl,
            uploadId: composed.uploadId,
            frameKey: selectedFrame?.frameKey,
            frameName: selectedFrame?.name,
            frameSource: selectedFrame?.source,
          });
      if (res?.ok) {
        setSavedResult({ ...res, uploadId: composed?.uploadId });
        if (onPhotoSaved) onPhotoSaved(res);
      } else {
        setSaveError('Không thể lưu ảnh để tạo mã QR. Vui lòng thử lại.');
      }
    } catch (err) {
      setSaveError(err?.message || 'Không thể tạo mã QR. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  const currentSave = paidSession || (!composing && savedResult?.uploadId === composed?.uploadId) ? savedResult : null;

  const resultReady = allSlotsFilled && !composing && composed?.blob.type === format;

  async function handleDownloadAndFinish() {
    if (!resultReady || saving || finishPending.current) return;
    finishPending.current = true;
    setFinishing(true);
    setFinishError('');
    try {
      if (downloadedResult.current !== composed.uploadId) {
        await downloadResultPhoto(composed.blob, format);
        downloadedResult.current = composed.uploadId;
      }
      if (paidSession) await paidSession.finish(await masterDataUrl());
      else onNewSession();
    } catch (error) {
      setFinishError(error?.message || 'Không thể tải ảnh hoặc hoàn tất phiên chụp. Vui lòng thử lại.');
    } finally {
      finishPending.current = false;
      setFinishing(false);
    }
  }

  async function openSavedPhoto() {
    try {
      await window.boothApi.openPhotoShare(currentSave.shareUrl);
    } catch {
      setSaveError('Không thể mở trang xem ảnh. Hãy thử tạo lại liên kết.');
    }
  }

  function pickPhoto(photoIndex) {
    setTrayCollapsed(false);
    setRevealedPhoto({ index: photoIndex });
    setSelection((current) => current.includes(photoIndex)
      ? current.filter((index) => index !== photoIndex)
      : current.length < slotCount ? [...current, photoIndex] : current);
  }

  const fullscreen = (
    <button type="button" className="pb-kiosk-icon-btn" onClick={onToggleFullscreen}
      aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}>
      <SvgIcon name={isFullscreen ? 'compress' : 'expand'} />
    </button>
  );

  return (
    <div className={`pb-desktop-kiosk pb-kiosk-wall pb-result-kiosk${paidSession ? ' booth-shell booth-customer booth-result-workspace' : ''}`}>
      {paidSession ? <BoothHeader station={station} step={3} title="Chọn và nhận ảnh">{fullscreen}</BoothHeader>
      : <header className="pb-kiosk-topbar">
        <div className="pb-kiosk-topbar-left">
          <button type="button" className="pb-kiosk-pill-btn" onClick={() => onRetake(selectedFrame)}>
            <SvgIcon name="refresh" /> <span>Chụp lại {photos.length} ảnh</span>
          </button>
          <button type="button" className="pb-kiosk-pill-btn" onClick={onNewSession}>
            <SvgIcon name="camera" /> <span>Photo Booth</span>
          </button>
        </div>
        {fullscreen}
      </header>}

      <main id={paidSession ? 'booth-content' : undefined} tabIndex={paidSession ? -1 : undefined} className="pb-result-wide pb-result-kiosk-body">
        <div className="pb-result-picker-layout">
          <aside className="pb-result-preview-col pb-kiosk-glass">
            {paidSession && <h2 className="booth-panel-heading">Xem trước ảnh chụp</h2>}
            <div className="pb-result-preview-box">
              {composing && !previewUrl && <p role="status">Đang chuẩn bị khung...</p>}
              {composeError && <p className="pb-result-error" role="alert">{composeError}</p>}
              {!selectedFrame && <p>Chưa có khung phù hợp với {photos.length} ảnh.</p>}
              {previewUrl && (
                <div className="pb-result-preview-img-wrap">
                  <img src={previewUrl} alt="Ảnh Photo Booth đã ghép"
                    className={`pb-result-strip-img ${composing ? 'is-updating' : ''}`} draggable={false} />
                  <div className="pb-preview-slot-layer">
                    {frameLayout?.slots.map((slot) => {
                      const photoIndex = assignments[slot.captureIndex];
                      if (photoIndex == null) return null;
                      return (
                        <button key={slot.id} type="button" className="pb-preview-hitbox is-filled"
                          aria-label={`Bỏ chọn ảnh ${photoIndex + 1} ở ô ${slot.captureIndex + 1}`}
                          style={{
                            left: `${slot.x / frameLayout.canvas.width * 100}%`,
                            top: `${slot.y / frameLayout.canvas.height * 100}%`,
                            width: `${slot.width / frameLayout.canvas.width * 100}%`,
                            height: `${slot.height / frameLayout.canvas.height * 100}%`,
                            transform: slot.rotation ? `rotate(${slot.rotation}deg)` : undefined,
                          }}
                          onClick={() => pickPhoto(photoIndex)} />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="pb-result-meta-line">
              <strong>{selectedFrame?.name}</strong>
              {composed && <span>{composed.width}×{composed.height} · {(composed.blob.size / 1048576).toFixed(2)} MB</span>}
            </div>

            <div className="pb-format-row" role="group" aria-label="Định dạng tải xuống">
              {[['image/png', 'PNG'], ['image/jpeg', 'JPEG']].map(([mime, label]) => (
                <button type="button" key={mime} className={`pb-seg-btn ${format === mime ? 'active' : ''}`}
                  aria-pressed={format === mime} onClick={() => setFormat(mime)}>{label}</button>
              ))}
            </div>

            <div className="pb-result-actions">
              {saveError && <p className="pb-result-error" role="alert">{saveError}</p>}
              {finishError && <p className="pb-result-error" role="alert">{finishError}</p>}
              {!allSlotsFilled && (
                <div className="pb-result-hint" role="status">
                  <span>
                    Đã chọn {selection.length}/{slotCount} ảnh. Chọn đủ {slotCount} ảnh để tải và kết thúc phiên.
                  </span>
                  {photos.length >= slotCount && (
                    <button
                      type="button"
                      className="pb-kiosk-pill-btn active"
                      onClick={() => setSelection(photos.slice(0, slotCount).map((_, index) => index))}
                    >
                      Điền tự động {slotCount} ảnh
                    </button>
                  )}
                </div>
              )}
              <button type="button" className="btn btn-gold full-width"
                disabled={!resultReady || saving || finishing}
                onClick={() => void handleDownloadAndFinish()}>
                <SvgIcon name="download" /> {finishing ? 'Đang tải và kết thúc phiên…' : `Tải ${format === 'image/jpeg' ? 'JPEG' : 'PNG'} và kết thúc phiên`}
              </button>
              <button type="button" className="btn btn-outline full-width"
                disabled={saving || finishing || (!paidSession && (!allSlotsFilled || composing || !composed?.blob))} onClick={handleSaveAndGenerateQr}>
                <SvgIcon name="qr" />
                {saving ? 'Đang tạo mã QR...' : currentSave?.qrDataUrl ? 'Cập nhật ảnh trong QR' : 'Tạo mã QR để lưu ảnh'}
              </button>
            </div>

            {currentSave && (
              <div className="pb-desktop-qr">
                <strong>{paidSession ? 'Quét QR để lưu ảnh' : currentSave.localGallery ? 'Đã lưu vào Kho ảnh thử' : 'Đã lưu vào kho ảnh riêng'}</strong>
                {currentSave.qrDataUrl ? (
                  <>
                    <img src={currentSave.qrDataUrl} alt="Mã QR tải ảnh" />
                    <p>{paidSession ? 'QR tải ảnh còn hiệu lực đến khi kết thúc phiên.' : 'Quét mã để mở trang ảnh. Mã có hiệu lực 5 phút.'}</p>
                    {paidSession && <a href={currentSave.shareUrl} target="_blank" rel="noreferrer">Mở trang lưu ảnh</a>}
                  </>
                ) : (
                  <>
                    <p>Cần địa chỉ MYFCam HTTPS công khai để mở ảnh trên điện thoại.</p>
                    {currentSave.shareUrl && (
                      <button type="button" className="pb-kiosk-pill-btn" onClick={openSavedPhoto}>Mở ảnh trên máy này</button>
                    )}
                  </>
                )}
              </div>
            )}
          </aside>

          <section className="pb-result-gallery-col">
            <div className={`pb-pick-tray pb-kiosk-glass ${trayCollapsed ? 'is-collapsed' : ''}`}>
              <div className="pb-pick-tray-head">
                <div>
                  <h2>Ảnh đã chụp</h2>
                  <p>{allSlotsFilled ? 'Bấm lại ảnh để bỏ chọn.' : 'Chọn đủ ảnh hoặc bấm Điền tự động để tải ảnh.'}</p>
                </div>
                {paidSession && <span className="booth-selection-count" role="status">{selection.length}/{slotCount} đã chọn</span>}
                <button type="button" className="pb-kiosk-pill-btn pb-desktop-tray-toggle" aria-expanded={!trayCollapsed}
                  onClick={() => setTrayCollapsed(!trayCollapsed)}>{trayCollapsed ? 'Mở khay ảnh' : 'Thu gọn'}</button>
              </div>

              <div className="pb-desktop-tray-content">
                <div className="pb-pick-tray-actions">
                  <button type="button" className="pb-kiosk-pill-btn active"
                    onClick={() => setSelection(photos.slice(0, slotCount).map((_, index) => index))}>Điền tự động</button>
                  <button type="button" className="pb-kiosk-pill-btn"
                    onClick={() => setSelection([])} disabled={paidSession && !selection.length}>Bỏ chọn tất cả</button>
                </div>

                <div className="pb-desktop-pick-grid" ref={pickTrayRef} tabIndex={0} role="group" aria-label="Các ảnh vừa chụp">
                  {photos.map((photo, index) => {
                    const assignedSlot = assignments.indexOf(index);
                    const badgeId = `pb-captured-order-${index}`;
                    return (
                      <button key={index} data-photo-index={index} type="button" className="pb-captured-pick-card"
                        onClick={() => pickPhoto(index)} aria-label={`Ảnh ${index + 1}`}
                        aria-pressed={assignedSlot !== -1} aria-describedby={assignedSlot !== -1 ? badgeId : undefined}>
                        <img src={photo} alt="" style={{ filter: activeFilter.cssFilter }} draggable={false} />
                        <span className="pb-captured-num">Ảnh {index + 1}</span>
                        {assignedSlot !== -1 && (
                          <span id={badgeId} className="pb-captured-slot-badge" aria-hidden="true">Ô #{assignedSlot + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pb-result-toolbar pb-kiosk-glass">
              {paidSession && <h2 className="booth-panel-heading">Khung và màu ảnh</h2>}
              <label className="pb-result-search">
                <SvgIcon name="search" />
                <input type="search" placeholder="Tìm tên khung ảnh..." aria-label="Tìm tên khung ảnh" value={search}
                  onChange={(event) => setSearch(event.target.value)} />
              </label>
              <div className="pb-result-cats" aria-label="Danh mục khung ảnh">
                {[{ id: 'all', name: 'Tất cả' },
                  ...(visibleFrames.some((frame) => frame.source === 'custom') ? [{ id: '__custom__', name: 'Khung riêng' }] : []),
                  ...categories.filter((category) => !paidSession || visibleFrames.some((frame) => frame.categoryKey === category.id))].map((category) => (
                  <button type="button" key={category.id} className={`pb-chip ${selectedCategory === category.id ? 'active' : ''}`}
                    aria-pressed={selectedCategory === category.id} onClick={() => setSelectedCategory(category.id)}>
                    {category.name}
                  </button>
                ))}
              </div>
              <div className="pb-result-filter-strip" aria-label="Đổi bộ lọc màu">
                {PHOTOBOOTH_FILTERS.map((filter) => (
                  <button type="button" key={filter.id} className={`pb-filter-pill ${filterId === filter.id ? 'active' : ''}`}
                    aria-pressed={filterId === filter.id} onClick={() => setFilterId(filter.id)}>{filter.label}</button>
                ))}
              </div>
            </div>

            {filteredFrames.length ? (
              <div className="pb-result-frame-grid" aria-label="Danh sách khung ảnh">
                {filteredFrames.map((frame) => {
                  const selected = selectedFrame?.frameKey === frame.frameKey;
                  return (
                    <button type="button" key={frame.frameKey} className={`pb-gallery-frame-card ${selected ? 'active' : ''}`}
                      aria-pressed={selected} onClick={() => {
                        const needed = getRequiredPhotoCount(frame);
                        setSelectedFrameKey(frame.frameKey);
                        setSelection((current) => {
                          const kept = current.slice(0, needed);
                          if (kept.length >= needed) return kept;
                          const remaining = photos
                            .map((_, idx) => idx)
                            .filter((idx) => !kept.includes(idx));
                          return [...kept, ...remaining].slice(0, needed);
                        });
                      }}>
                      <div className="pb-gallery-frame-img-wrap">
                        <img src={boothAssetUrl(frame.thumbnail_url || frame.frame_url)} alt={frame.name} loading="lazy" />
                      </div>
                      <div className="pb-gallery-frame-info"><strong>{frame.name}</strong>
                        <small>{frame.category?.name || (frame.source === 'custom' ? 'Khung riêng' : 'MYFCam')}</small>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : <p className="pb-desktop-empty">Không tìm thấy khung tương thích ({photos.length} ảnh).</p>}
          </section>
        </div>
      </main>
    </div>
  );
}
