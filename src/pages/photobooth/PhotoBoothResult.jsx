import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, Loader } from '../../components/common/UI';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import { photoboothService } from '../../services/photoboothService';
import { frameThemes } from '../../photobooth/themeFrames';
import { revealTrayPhoto } from '../../photobooth/photoTray';
import {
  PHOTOBOOTH_FILTERS,
  composePhotoBoothImage,
  getFilterById,
  getRequiredPhotoCount,
  normalizeLayoutConfig,
} from '../../photobooth/composer';
import {
  clearActivePhotoSession,
  loadActivePhotoSession,
  saveActivePhotoSession,
} from '../../photobooth/sessionStore';
import '../../styles/photobooth.css';
import '../../photobooth/photoTray.css';

const mobileResultQuery = '(max-width: 700px), (max-height: 500px) and (pointer: coarse)';

function normalizeAssignments(saved, requiredCount, photoCount) {
  if (!Array.isArray(saved)) {
    // Backward compatibility when a session has photos without explicit slotAssignments
    return Array.from({ length: requiredCount }, (_, idx) =>
      photoCount > 0 ? (idx < photoCount ? idx : idx % photoCount) : null,
    );
  }
  return Array.from({ length: requiredCount }, (_, idx) => {
    const val = saved[idx];
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val < photoCount) {
      return val;
    }
    return null;
  });
}

export default function PhotoBoothResult() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useShop();

  const [sessionData, setSessionData] = useState(() => loadActivePhotoSession());
  const [selectedFrame, setSelectedFrame] = useState(() => loadActivePhotoSession()?.frame || null);
  const [filterId, setFilterId] = useState(() => loadActivePhotoSession()?.filterId || 'original');
  const [format, setFormat] = useState('image/png');
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia?.(mobileResultQuery)?.matches ?? false,
  );
  const [trayCollapsed, setTrayCollapsed] = useState(false);
  const pickTrayRef = useRef(null);
  const [revealedPhoto, setRevealedPhoto] = useState(null);
  useEffect(() => {
    if (revealedPhoto) revealTrayPhoto(pickTrayRef.current, revealedPhoto.index);
  }, [revealedPhoto]);

  useEffect(() => {
    const media = window.matchMedia?.(mobileResultQuery);
    if (!media) return undefined;
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  const photos = useMemo(() => sessionData?.photos || [], [sessionData]);
  const photoCount = photos.length;
  const requiredSlots = useMemo(
    () => (selectedFrame ? getRequiredPhotoCount(selectedFrame) : Math.max(photoCount, 4)),
    [selectedFrame, photoCount],
  );
  const activeFilter = useMemo(() => getFilterById(filterId), [filterId]);

  // Click-to-fill slot assignments: each frame slot holds a photo index (0..photoCount-1) or null
  const [slotAssignments, setSlotAssignments] = useState(() =>
    normalizeAssignments(sessionData?.slotAssignments, requiredSlots, photoCount),
  );
  // Optional manually targeted slot when user clicks an empty slot (#1..#4)
  const [manualTargetSlot, setManualTargetSlot] = useState(null);
  // Drag-and-drop state
  const [dragPayload, setDragPayload] = useState(null);
  const [dragOverSlot, setDragOverSlot] = useState(null);
  const [dragOverTray, setDragOverTray] = useState(false);

  const frameLayout = useMemo(
    () =>
      selectedFrame
        ? normalizeLayoutConfig(
            selectedFrame.layout_config || selectedFrame.layoutConfig,
            selectedFrame.canvas_width || selectedFrame.canvasWidth || 1200,
            selectedFrame.canvas_height || selectedFrame.canvasHeight || 3600,
          )
        : null,
    [selectedFrame],
  );

  const [categories, setCategories] = useState([]);
  const [compatibleFrames, setCompatibleFrames] = useState([]);
  const [activeCategory, setActiveCategory] = useState(() => {
    const slug = selectedFrame?.category?.slug;
    return Object.hasOwn(frameThemes, slug) ? slug : 'all';
  });
  const [search, setSearch] = useState('');

  const [composed, setComposed] = useState(null);
  const [composing, setComposing] = useState(false);
  const [composeError, setComposeError] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedPhoto, setSavedPhoto] = useState(null);
  const [sharing, setSharing] = useState(false);

  const completionSentRef = useRef(Boolean(sessionData?.completedReported));
  const previewUrlRef = useRef('');

  // Keep slotAssignments aligned if frame slot count changes
  useEffect(() => {
    setSlotAssignments((prev) => {
      if (prev.length === requiredSlots) return prev;
      return normalizeAssignments(prev, requiredSlots, photoCount);
    });
    setManualTargetSlot((prev) => (prev !== null && prev >= requiredSlots ? null : prev));
  }, [requiredSlots, photoCount]);

  // Next slot that will receive a clicked photo
  const nextEmptySlot = useMemo(
    () => slotAssignments.findIndex((val) => val === null),
    [slotAssignments],
  );
  const effectiveTargetSlot =
    isMobile && manualTargetSlot !== null ? manualTargetSlot : nextEmptySlot;

  const filledCount = useMemo(
    () => slotAssignments.filter((val) => val !== null).length,
    [slotAssignments],
  );
  const allSlotsFilled = requiredSlots > 0 && filledCount >= requiredSlots;

  // Resolve assigned data URLs per frame slot
  const assignedPhotos = useMemo(
    () => slotAssignments.map((photoIdx) => (photoIdx !== null ? photos[photoIdx] || null : null)),
    [slotAssignments, photos],
  );

  // Map each captured photo index -> array of 1-based slot numbers it currently occupies
  const slotsByPhotoIndex = useMemo(() => {
    const map = new Map();
    slotAssignments.forEach((photoIdx, slotIdx) => {
      if (photoIdx === null) return;
      const list = map.get(photoIdx) || [];
      list.push(slotIdx + 1);
      map.set(photoIdx, list);
    });
    return map;
  }, [slotAssignments]);

  useEffect(() => {
    if (!photoCount) return;
    let active = true;
    photoboothService
      .getCategories()
      .then((items) => {
        if (active) setCategories(Array.isArray(items) ? items : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [photoCount]);

  // Fetch compatible frames for active category
  useEffect(() => {
    if (!photoCount) return;
    let active = true;
    async function loadGallery() {
      try {
        const frameRes = await photoboothService.getFrames({
          category: activeCategory === 'all' ? undefined : activeCategory,
          photo_count: photoCount,
          per_page: 50,
        });
        if (!active) return;
        const list = (frameRes?.items || []).filter(
          (item) => getRequiredPhotoCount(item) === photoCount,
        );
        setCompatibleFrames(list);
      } catch {
        // Non-blocking
      }
    }
    loadGallery();
    return () => {
      active = false;
    };
  }, [activeCategory, photoCount]);

  const visibleFrames = useMemo(() => {
    const query = search.trim().toLowerCase();
    return compatibleFrames.filter((frame) => {
      const catSlug = frame.category?.slug || frame.category_slug || '';
      const catId = String(frame.category_id || frame.category?.id || '');
      if (activeCategory !== 'all' && catSlug !== activeCategory && catId !== activeCategory) {
        return false;
      }
      if (!query) return true;
      return (
        String(frame.name || '')
          .toLowerCase()
          .includes(query) ||
        String(frame.category?.name || '')
          .toLowerCase()
          .includes(query)
      );
    });
  }, [compatibleFrames, activeCategory, search]);

  // Compose live frame preview whenever frame, assigned photos, target slot, filter, or format changes
  useEffect(() => {
    if (!selectedFrame || !photos.length) return;
    let cancelled = false;

    async function runCompose() {
      setComposing(true);
      setComposeError('');
      try {
        const result = await composePhotoBoothImage({
          frame: selectedFrame,
          photos: assignedPhotos,
          filterId,
          format,
          quality: 0.95,
          showEmptyPlaceholders: !allSlotsFilled,
          highlightSlotIndex: !allSlotsFilled ? effectiveTargetSlot : -1,
        });
        if (cancelled) return;

        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        const objectUrl = URL.createObjectURL(result.blob);
        previewUrlRef.current = objectUrl;
        setComposed({ ...result, previewUrl: objectUrl });
        setSavedPhoto(null);

        if (sessionData) {
          saveActivePhotoSession({
            ...sessionData,
            frame: selectedFrame,
            filterId,
            slotAssignments,
            completedReported: completionSentRef.current,
          });
        }

        if (allSlotsFilled && sessionData?.sessionId && !completionSentRef.current) {
          completionSentRef.current = true;
          photoboothService
            .completeSession(sessionData.sessionId, sessionData.sessionToken)
            .then(() => {
              const current = loadActivePhotoSession();
              if (current?.sessionId === sessionData.sessionId && current.photos === photos) {
                saveActivePhotoSession({ ...current, completedReported: true });
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        if (cancelled) return;
        setComposeError(err.message || 'Không thể ghép ảnh vào khung.');
      } finally {
        if (!cancelled) setComposing(false);
      }
    }

    runCompose();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFrame, filterId, format, assignedPhotos, allSlotsFilled, effectiveTargetSlot]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = '';
      }
    };
  }, []);

  if (!sessionData || !selectedFrame || !photos.length) {
    return (
      <div className="pb-kiosk-wall pb-result-kiosk">
        <div className="container pb-empty-result">
          <div className="empty-state pb-kiosk-empty-card">
            <Icon name="camera-retro" />
            <h2>Chưa có ảnh để ghép</h2>
            <p className="muted-text">
              Mở buồng chụp Photo Booth để chụp ảnh, rồi chọn ảnh để ghép vào khung.
            </p>
            <Link to="/photobooth" className="btn btn-gold">
              Mở Photo Booth
            </Link>
          </div>
        </div>
      </div>
    );
  }

  function handlePickCapturedPhoto(photoIdx) {
    if (!isMobile) {
      setSlotAssignments((prev) => {
        const selected = [...new Set(prev.filter((index) => index !== null))];
        const next = selected.includes(photoIdx)
          ? selected.filter((index) => index !== photoIdx)
          : [...selected, photoIdx];
        return normalizeAssignments(next, requiredSlots, photoCount);
      });
      return;
    }

    // 1. If this photo is ALREADY in the frame, clicking it again returns it to its original position in the tray!
    const existingSlotIdx = slotAssignments.indexOf(photoIdx);
    if (existingSlotIdx >= 0) {
      setSlotAssignments((prev) => prev.map((val) => (val === photoIdx ? null : val)));
      setManualTargetSlot(null);
      return;
    }

    // 2. If user explicitly targeted a specific slot (#1..#4), fill that slot
    if (manualTargetSlot !== null) {
      setSlotAssignments((prev) => {
        const next = [...prev];
        next[manualTargetSlot] = photoIdx;
        return next;
      });
      setManualTargetSlot(null);
      return;
    }

    // 3. Otherwise automatically fill the next empty slot in order (1 -> 2 -> 3 -> 4)
    const emptyIdx = slotAssignments.findIndex((val) => val === null);
    if (emptyIdx >= 0) {
      setSlotAssignments((prev) => {
        const next = [...prev];
        next[emptyIdx] = photoIdx;
        return next;
      });
      return;
    }

    toast('Khung đã đủ ảnh. Bấm vào ảnh để trả về khay hoặc kéo thả để đổi vị trí.', 'info');
  }

  function handleSlotClick(slotIdx) {
    const assignedIdx = slotAssignments[slotIdx];
    if (assignedIdx != null) {
      setTrayCollapsed(false);
      setRevealedPhoto({ index: assignedIdx });
    }
    if (!isMobile) {
      if (assignedIdx != null) handlePickCapturedPhoto(assignedIdx);
      return;
    }

    // Clicking a filled slot returns that photo back to its original position in the tray
    if (assignedIdx !== null && assignedIdx !== undefined) {
      setSlotAssignments((prev) => {
        const next = [...prev];
        next[slotIdx] = null;
        return next;
      });
      if (manualTargetSlot === slotIdx) setManualTargetSlot(null);
      return;
    }
    // Clicking an empty slot targets it for the next photo click
    setManualTargetSlot((prev) => (prev === slotIdx ? null : slotIdx));
  }

  function handleDragStartSlot(slotIdx, event) {
    const photoIdx = slotAssignments[slotIdx];
    if (photoIdx === null || photoIdx === undefined) {
      event.preventDefault();
      return;
    }
    const payload = { type: 'slot', slotIdx, photoIdx };
    setDragPayload(payload);
    try {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/json', JSON.stringify(payload));
    } catch {
      // Ignore synthetic drag environments
    }
  }

  function readDragPayload(event) {
    if (dragPayload) return dragPayload;
    try {
      const raw = event.dataTransfer?.getData('application/json');
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore parse errors
    }
    return null;
  }

  function clearDragState() {
    setDragPayload(null);
    setDragOverSlot(null);
    setDragOverTray(false);
  }

  function handleDropOnSlot(targetSlotIdx, event) {
    event.preventDefault();
    const payload = readDragPayload(event);
    clearDragState();
    if (!payload) return;

    if (payload.type === 'slot' && payload.slotIdx !== targetSlotIdx) {
      const sourceSlotIdx = payload.slotIdx;
      setSlotAssignments((prev) => {
        const next = [...prev];
        const temp = next[targetSlotIdx];
        next[targetSlotIdx] = next[sourceSlotIdx];
        next[sourceSlotIdx] = temp;
        return next;
      });
      setManualTargetSlot(null);
    }
  }

  function handleDropOnTray(event) {
    event.preventDefault();
    const payload = readDragPayload(event);
    clearDragState();
    if (payload?.type === 'slot') {
      setSlotAssignments((prev) => {
        const next = [...prev];
        next[payload.slotIdx] = null;
        return next;
      });
    }
  }

  function handleAutoFillAll() {
    setSlotAssignments(
      Array.from({ length: requiredSlots }, (_, idx) => (idx < photoCount ? idx : idx % photoCount)),
    );
    setManualTargetSlot(null);
  }

  function handleClearAllSlots() {
    setSlotAssignments(Array.from({ length: requiredSlots }, () => null));
    setManualTargetSlot(null);
  }

  function handleClearSingleSlot(slotIdx, event) {
    event.stopPropagation();
    setSlotAssignments((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
    if (manualTargetSlot === slotIdx) {
      setManualTargetSlot(null);
    }
  }

  function handleDownload() {
    if (!composed?.previewUrl || !allSlotsFilled || composing) return;
    const ext = format === 'image/jpeg' ? 'jpg' : 'png';
    const slug = selectedFrame.slug || 'myfcam-photobooth';
    const link = document.createElement('a');
    link.href = composed.previewUrl;
    link.download = `${slug}-${Date.now()}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function handleShare() {
    if (!composed?.blob || !allSlotsFilled || typeof navigator === 'undefined' || !navigator.share) {
      return;
    }
    setSharing(true);
    try {
      const ext = format === 'image/jpeg' ? 'jpg' : 'png';
      const file = new File([composed.blob], `myfcam-photobooth.${ext}`, { type: format });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Ảnh chụp tại VYART Photo Booth',
          text: `Khung ${selectedFrame.name} từ VYART Photo Booth`,
          files: [file],
        });
      } else {
        await navigator.share({
          title: 'VYART Photo Booth',
          text: 'Chụp ảnh Photo Booth trên trình duyệt tại VYART',
          url: window.location.origin + '/photobooth',
        });
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        toast('Không thể chia sẻ ảnh trên trình duyệt này.', 'error');
      }
    } finally {
      setSharing(false);
    }
  }

  async function handleSaveToAccount() {
    if (!composed?.blob || !allSlotsFilled || composing || saving) return;
    if (!user) {
      saveActivePhotoSession({
        ...sessionData,
        frame: selectedFrame,
        filterId,
        slotAssignments,
      });
      toast('Vui lòng đăng nhập để lưu ảnh vào thư viện cá nhân.', 'info');
      navigate('/login', { state: { from: '/photobooth/result' } });
      return;
    }

    setSaving(true);
    try {
      let targetSessionId = sessionData.sessionId;
      let targetSessionToken = sessionData.sessionToken;

      if (!targetSessionId || selectedFrame.id !== sessionData.frame?.id) {
        const created = await photoboothService.startSession(selectedFrame.id);
        targetSessionId = created?.id;
        targetSessionToken = created?.session_token || null;
        const updatedSession = {
          ...sessionData,
          sessionId: targetSessionId,
          sessionToken: targetSessionToken,
          frame: selectedFrame,
          filterId,
          slotAssignments,
        };
        setSessionData(updatedSession);
        saveActivePhotoSession(updatedSession);
      }

      const master = composed.blob.type === 'image/png' ? composed : await composePhotoBoothImage({
        frame: selectedFrame, photos: assignedPhotos, filterId, format: 'image/png', asBlob: true,
      });
      const uploaded = await photoboothService.saveSessionPhoto(targetSessionId, {
        blob: master.blob,
        mimeType: 'image/png',
        width: master.width,
        height: master.height,
        sessionToken: targetSessionToken,
      });
      setSavedPhoto(uploaded);
      toast('Đã lưu ảnh vào thư viện riêng của bạn.', 'success');
    } catch (err) {
      toast(err.message || 'Không thể lưu ảnh lên tài khoản. Vui lòng thử lại.', 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleRetake() {
    clearActivePhotoSession();
    navigate(`/photobooth/studio?frame=${encodeURIComponent(selectedFrame.slug || '')}`);
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  function renderCapturedPhoto(photoSrc, photoIdx) {
    const placedSlots = slotsByPhotoIndex.get(photoIdx) || [];
    const isPlaced = placedSlots.length > 0;
    const badgeId = `pb-captured-order-${photoIdx}`;
    return (
      <button
        key={`photo-${photoIdx}`}
        type="button"
        className="pb-captured-pick-card"
        data-photo-index={photoIdx}
        onClick={() => handlePickCapturedPhoto(photoIdx)}
        aria-label={
          isMobile
            ? `${isPlaced ? 'Trả ảnh' : 'Chọn ảnh'} ${photoIdx + 1}${isPlaced ? ' về khay' : ''}`
            : `Ảnh ${photoIdx + 1}`
        }
        aria-pressed={isMobile ? undefined : isPlaced}
        aria-describedby={isPlaced && !isMobile ? badgeId : undefined}
      >
        <img src={photoSrc} alt="" style={{ filter: activeFilter.cssFilter }} draggable="false" />
        <span className="pb-captured-num">Ảnh {photoIdx + 1}</span>
        {isPlaced && (
          <span id={badgeId} className="pb-captured-slot-badge" aria-hidden="true">
            <Icon name="check" /> Ô #{placedSlots.join(', #')}
          </span>
        )}
      </button>
    );
  }

  function renderFrameSlot(assignedIdx, slotIdx) {
    const isTarget = effectiveTargetSlot === slotIdx;
    const thumb = assignedIdx !== null ? photos[assignedIdx] : null;
    const isDragOver = dragOverSlot === slotIdx;
    return (
      <div
        key={`slot-${slotIdx}`}
        draggable={!isMobile && Boolean(thumb)}
        className={`pb-slot-chip ${thumb ? 'is-filled' : ''} ${isTarget ? 'is-target' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
        onDragStart={(event) => handleDragStartSlot(slotIdx, event)}
        onDragEnd={clearDragState}
        onDragOver={(event) => {
          event.preventDefault();
          if (dragOverSlot !== slotIdx) setDragOverSlot(slotIdx);
        }}
        onDragLeave={() => {
          if (dragOverSlot === slotIdx) setDragOverSlot(null);
        }}
        onDrop={(event) => handleDropOnSlot(slotIdx, event)}
      >
        <button
          type="button"
          className="pb-slot-chip-main"
          aria-label={thumb ? `Trả ảnh ${assignedIdx + 1} khỏi ô ${slotIdx + 1}` : `Chọn ô ${slotIdx + 1}`}
          onClick={() => handleSlotClick(slotIdx)}
        >
          {thumb ? (
            <img
              src={thumb}
              alt=""
              className="pb-slot-chip-thumb"
              style={{ filter: activeFilter.cssFilter }}
              draggable="false"
            />
          ) : (
            <span className="pb-slot-chip-num">{slotIdx + 1}</span>
          )}
          <span className="pb-slot-chip-info">
            <strong>Ô #{slotIdx + 1}</strong>
            <small>
              {thumb
                ? `Ảnh ${assignedIdx + 1} · Bấm để trả`
                : isTarget
                  ? 'Chọn ảnh để điền'
                  : isMobile
                    ? 'Bấm để chọn ô'
                    : 'Kéo thả vào đây'}
            </small>
          </span>
        </button>
        {thumb && (
          <button
            type="button"
            className="pb-slot-chip-clear"
            onClick={(event) => handleClearSingleSlot(slotIdx, event)}
            aria-label={`Xóa ảnh khỏi ô #${slotIdx + 1}`}
          >
            <Icon name="xmark" />
          </button>
        )}
      </div>
    );
  }

  const trayActions = (
    <div className="pb-pick-tray-actions">
      <button type="button" className="pb-kiosk-pill-btn active" onClick={handleAutoFillAll}>
        <Icon name="wand-magic-sparkles" />
        <span>Điền tự động</span>
      </button>
      {filledCount > 0 && (
        <button type="button" className="pb-kiosk-pill-btn" onClick={handleClearAllSlots}>
          <Icon name="eraser" />
          <span>Xóa hết ô</span>
        </button>
      )}
    </div>
  );

  const photoTray = (
    <div
      className={`pb-pick-tray pb-kiosk-glass ${isMobile ? 'pb-mobile-pick-tray' : ''} ${dragOverTray ? 'is-tray-drop-active' : ''}`}
      onDragOver={(event) => {
        if (dragPayload?.type === 'slot') {
          event.preventDefault();
          if (!dragOverTray) setDragOverTray(true);
        }
      }}
      onDragLeave={() => setDragOverTray(false)}
      onDrop={handleDropOnTray}
    >
      <div className="pb-pick-tray-head">
        <div>
          <h2>
            <Icon name="images" />
            Ảnh đã chụp
          </h2>
          {!isMobile && (
            <p className="muted-text">
              {allSlotsFilled
                ? 'Đã điền đủ ảnh. Bấm lại một ảnh để bỏ chọn.'
                : 'Bấm từng ảnh theo thứ tự bạn muốn ghép vào khung.'}
            </p>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            className="pb-kiosk-pill-btn pb-pick-tray-toggle"
            aria-expanded={!trayCollapsed}
            aria-controls="pb-mobile-pick-content"
            aria-label={trayCollapsed ? 'Mở khay ảnh' : 'Thu gọn để xem ảnh'}
            onClick={() => setTrayCollapsed((closed) => !closed)}
          >
            <Icon name={trayCollapsed ? 'chevron-down' : 'chevron-up'} />
            <span>{trayCollapsed ? 'Mở khay ảnh' : 'Thu gọn'}</span>
          </button>
        ) : trayActions}
      </div>

      {isMobile ? (
        <div id="pb-mobile-pick-content" className="pb-mobile-pick-content" hidden={trayCollapsed}>
          {trayActions}
          <div
            className="pb-mobile-pick-track"
            ref={pickTrayRef}
            role="region"
            aria-label="Ảnh đã chụp và ô khung"
            tabIndex={0}
          >
            {Array.from({ length: Math.max(photoCount, requiredSlots) }, (_, index) => (
              <div
                key={index}
                className="pb-mobile-pick-pair"
                role="group"
                aria-label={`Ảnh và ô khung ${index + 1}`}
              >
                {photos[index] && renderCapturedPhoto(photos[index], index)}
                {index < requiredSlots && renderFrameSlot(slotAssignments[index] ?? null, index)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="pb-captured-pick-grid" ref={pickTrayRef} tabIndex={0} role="group" aria-label="Các ảnh vừa chụp">
          {photos.map(renderCapturedPhoto)}
        </div>
      )}
    </div>
  );

  return (
    <div className="pb-kiosk-wall pb-result-kiosk">
      {/* Top Floating Kiosk Bar */}
      <header className="pb-kiosk-topbar">
        <div className="pb-kiosk-topbar-left">
          <button type="button" className="pb-kiosk-pill-btn" onClick={handleRetake}>
            <Icon name="rotate-left" />
            <span>Chụp lại 4 ảnh</span>
          </button>
          <Link to="/photobooth" className="pb-kiosk-pill-btn">
            <Icon name="house" />
            <span>Photo Booth</span>
          </Link>
        </div>
      </header>

      <div className="container pb-result-wide pb-result-kiosk-body">
        <div className="pb-result-picker-layout">
          {isMobile && photoTray}
          {/* Left Sticky Live Frame Preview Column */}
          <aside className="pb-result-preview-col pb-kiosk-glass">
            <div className="pb-result-preview-box">
              {composing && !composed ? (
                <Loader text="Đang chuẩn bị khung…" />
              ) : composeError ? (
                <div className="empty-state" role="alert">
                  <Icon name="triangle-exclamation" />
                  <p>{composeError}</p>
                </div>
              ) : composed?.previewUrl ? (
                <div className="pb-result-preview-img-wrap">
                  <img
                    src={composed.previewUrl}
                    alt={`Ảnh Photo Booth khung ${selectedFrame.name}`}
                    className={`pb-result-strip-img ${composing ? 'is-updating' : ''}`}
                    draggable="false"
                  />
                  {/* Interactive transparent slot hitboxes directly over the live frame preview */}
                  {frameLayout?.slots?.length > 0 && (
                    <div className="pb-preview-slot-layer">
                      {frameLayout.slots.map((slot) => {
                        const slotIdx = slot.captureIndex;
                        const assignedIdx = slotAssignments[slotIdx];
                        const isFilled = assignedIdx !== null && assignedIdx !== undefined;
                        if (!isMobile && !isFilled) return null;
                        const isDragOver = dragOverSlot === slotIdx;
                        return (
                          <button
                            key={slot.id || slotIdx}
                            type="button"
                            draggable={isMobile && isFilled}
                            className={`pb-preview-hitbox ${isFilled ? 'is-filled' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
                            style={{
                              left: `${(slot.x / frameLayout.canvas.width) * 100}%`,
                              top: `${(slot.y / frameLayout.canvas.height) * 100}%`,
                              width: `${(slot.width / frameLayout.canvas.width) * 100}%`,
                              height: `${(slot.height / frameLayout.canvas.height) * 100}%`,
                              transform: slot.rotation ? `rotate(${slot.rotation}deg)` : undefined,
                            }}
                            onClick={() => handleSlotClick(slotIdx)}
                            onDragStart={isMobile ? (e) => handleDragStartSlot(slotIdx, e) : undefined}
                            onDragEnd={isMobile ? clearDragState : undefined}
                            onDragOver={isMobile ? (e) => {
                              e.preventDefault();
                              if (dragOverSlot !== slotIdx) setDragOverSlot(slotIdx);
                            } : undefined}
                            onDragLeave={isMobile ? () => {
                              if (dragOverSlot === slotIdx) setDragOverSlot(null);
                            } : undefined}
                            onDrop={isMobile ? (e) => handleDropOnSlot(slotIdx, e) : undefined}
                            title={
                              isFilled
                                ? `Bấm để bỏ chọn ảnh ${assignedIdx + 1}`
                                : `Ô #${slotIdx + 1}: Thả ảnh vào đây hoặc bấm để chọn ô`
                            }
                            aria-label={
                              isFilled
                                ? `Trả ảnh ở ô ${slotIdx + 1} về vị trí cũ`
                                : `Chọn ô khung số ${slotIdx + 1}`
                            }
                          >
                            {isFilled && (
                              <span className="pb-preview-hitbox-hint">
                                <Icon name="rotate-left" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="pb-result-meta-line">
              <strong>{selectedFrame.name}</strong>
              {!allSlotsFilled ? (
                <span className="pb-fill-hint">
                  {isMobile && trayCollapsed ? 'Mở khay ảnh' : 'Bấm ảnh trong khay'} để điền ô #
                  {effectiveTargetSlot + 1}
                </span>
              ) : (
                composed && (
                  <span>
                    {composed.width}×{composed.height} ·{' '}
                    {(composed.blob.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                )
              )}
            </div>

            <div className="pb-format-row" role="group" aria-label="Định dạng tải xuống">
              <button
                type="button"
                className={`pb-seg-btn ${format === 'image/png' ? 'active' : ''}`}
                onClick={() => setFormat('image/png')}
              >
                PNG
              </button>
              <button
                type="button"
                className={`pb-seg-btn ${format === 'image/jpeg' ? 'active' : ''}`}
                onClick={() => setFormat('image/jpeg')}
              >
                JPEG
              </button>
            </div>

            <div className="pb-result-actions">
              <button
                type="button"
                className="btn btn-gold full-width"
                disabled={composing || !composed || !allSlotsFilled}
                onClick={handleDownload}
              >
                <Icon name="download" />
                {allSlotsFilled
                  ? 'Tải ảnh về máy'
                  : `Chọn đủ ${requiredSlots} ảnh để tải (${filledCount}/${requiredSlots})`}
              </button>

              <button
                type="button"
                className="btn btn-outline full-width"
                disabled={composing || !composed || !allSlotsFilled || saving}
                onClick={handleSaveToAccount}
              >
                <Icon name={savedPhoto ? 'check' : 'cloud-arrow-up'} />
                {saving
                  ? 'Đang lưu ảnh…'
                  : savedPhoto
                    ? 'Đã lưu vào tài khoản'
                    : user
                      ? 'Lưu vào tài khoản VYART'
                      : 'Đăng nhập để lưu vào tài khoản'}
              </button>

              {savedPhoto && (
                <Link to="/profile?tab=photos" className="pb-saved-link">
                  <Icon name="images" /> Xem thư viện ảnh cá nhân
                </Link>
              )}

              {canShare && (
                <button
                  type="button"
                  className="btn btn-outline full-width"
                  disabled={composing || !composed || !allSlotsFilled || sharing}
                  onClick={handleShare}
                >
                  <Icon name="share-nodes" /> {sharing ? 'Đang mở tùy chọn chia sẻ…' : 'Chia sẻ ảnh'}
                </button>
              )}
            </div>
          </aside>

          {/* Right Column: 1. Click-to-Fill Captured Photos Tray + 2. Frame & Filter Picker */}
          <section className="pb-result-gallery-col">
            {!isMobile && photoTray}

            {/* Step 2: Frame & Filter Selector */}
            <div className="pb-result-toolbar pb-kiosk-glass">
              <div className="pb-result-search">
                <Icon name="magnifying-glass" />
                <input
                  type="search"
                  aria-label="Tìm tên khung ảnh"
                  placeholder="Tìm tên khung ảnh..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="pb-result-cats" role="tablist" aria-label="Danh mục khung ảnh">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === 'all'}
                  className={`pb-chip ${activeCategory === 'all' ? 'active' : ''}`}
                  onClick={() => setActiveCategory('all')}
                >
                  Tất cả
                </button>
                {categories.map((cat) => {
                  const key = cat.slug || String(cat.id);
                  return (
                    <button
                      key={cat.id || key}
                      type="button"
                      role="tab"
                      aria-selected={activeCategory === key}
                      className={`pb-chip ${activeCategory === key ? 'active' : ''}`}
                      onClick={() => setActiveCategory(key)}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>

              <div className="pb-result-filter-strip" aria-label="Đổi bộ lọc màu">
                {PHOTOBOOTH_FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`pb-filter-pill ${filterId === item.id ? 'active' : ''}`}
                    onClick={() => setFilterId(item.id)}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {visibleFrames.length === 0 ? (
              <div className="empty-state pb-kiosk-glass">
                <p className="muted-text">
                  Không tìm thấy khung tương thích ({photoCount} ảnh) cho bộ lọc hiện tại.
                </p>
              </div>
            ) : (
              <div className="pb-result-frame-grid" aria-label="Danh sách khung ảnh">
                {visibleFrames.map((frame) => {
                  const isActive = selectedFrame.id === frame.id;
                  return (
                    <button
                      key={frame.id || frame.slug}
                      type="button"
                      className={`pb-gallery-frame-card ${isActive ? 'active' : ''}`}
                      onClick={() => setSelectedFrame(frame)}
                      aria-pressed={isActive}
                    >
                      <div className="pb-gallery-frame-img-wrap">
                        <img
                          src={frame.thumbnail_url || frame.frame_url}
                          alt={frame.name}
                          loading="lazy"
                        />
                      </div>
                      <div className="pb-gallery-frame-info">
                        <strong>{frame.name}</strong>
                        <small>{frame.category?.name || 'myfcam'}</small>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
