import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon, Loader } from '../../components/common/UI';
import { useShop } from '../../state/ShopContext';
import { photoboothService } from '../../services/photoboothService';
import { r2AssetUrl } from '../../utils/assets';
import { revealTrayPhoto } from '../../photobooth/photoTray';
import {
  COUNTDOWN_OPTIONS,
  PHOTOBOOTH_FILTERS,
  getFilterById,
  getRequiredPhotoCount,
  normalizeLayoutConfig,
  playShutterSound,
} from '../../photobooth/composer';
import {
  captureFrameFromVideo,
  checkCameraSupport,
  listVideoCameras,
  startCameraStream,
  stopCameraStream,
} from '../../photobooth/camera';
import { saveActivePhotoSession } from '../../photobooth/sessionStore';
import { studioFramesQuery } from '../../photobooth/themeFrames';
import '../../styles/photobooth.css';
import '../../photobooth/photoTray.css';

export default function PhotoBoothStudio() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useShop();

  const initialParams = useRef(searchParams);

  const [selectedFrame, setSelectedFrame] = useState(null);
  const [frameLoading, setFrameLoading] = useState(true);
  const [frameError, setFrameError] = useState('');

  // Camera state
  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const streamRef = useRef(null);
  const autoStartRef = useRef(false);
  const countdownTimerRef = useRef(null);
  const flashTimerRef = useRef(null);
  const captureRunRef = useRef(0);
  const sessionRequestRef = useRef(null);

  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [facingMode, setFacingMode] = useState('user');
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState('');

  // Capture controls
  const [mirrored, setMirrored] = useState(true);
  const [countdownSeconds, setCountdownSeconds] = useState(3);
  const [filterId, setFilterId] = useState('original');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Capture session progress
  const [photos, setPhotos] = useState([]);
  const captureTrayRef = useRef(null);
  const [latestCapture, setLatestCapture] = useState(null);
  useEffect(() => {
    if (latestCapture) revealTrayPhoto(captureTrayRef.current, latestCapture.index);
  }, [latestCapture]);
  const [capturing, setCapturing] = useState(false);
  const [countdownValue, setCountdownValue] = useState(null);
  const [activeSlotIndex, setActiveSlotIndex] = useState(null);
  const [flashActive, setFlashActive] = useState(false);
  const [serverSession, setServerSession] = useState(null);

  const activeFilter = useMemo(() => getFilterById(filterId), [filterId]);
  const requiredShots = useMemo(
    () => (selectedFrame ? getRequiredPhotoCount(selectedFrame) : 4),
    [selectedFrame],
  );

  // Load active frames ONCE on mount so switching frames never unmounts the studio or camera
  useEffect(() => {
    let active = true;
    const requestedSlug = initialParams.current.get('frame');
    async function loadFrames() {
      setFrameLoading(true);
      setFrameError('');
      try {
        const res = await photoboothService.getFrames(studioFramesQuery(initialParams.current));
        if (!active) return;
        const list = Array.isArray(res?.items) ? res.items : [];

        if (requestedSlug) {
          const foundInList = list.find((item) => item.slug === requestedSlug);
          if (foundInList) {
            setSelectedFrame(foundInList);
          } else {
            try {
              const single = await photoboothService.getFrameBySlug(requestedSlug);
              if (!active) return;
              setSelectedFrame(single);
            } catch {
              if (!active) return;
              setFrameError('Khung ảnh bạn chọn hiện không khả dụng hoặc đã bị tạm ngưng.');
              setSelectedFrame(list[0] || null);
            }
          }
        } else {
          setSelectedFrame(list[0] || null);
        }
      } catch (err) {
        if (!active) return;
        setFrameError(err.message || 'Không thể tải danh sách khung ảnh.');
      } finally {
        if (active) setFrameLoading(false);
      }
    }
    loadFrames();
    return () => {
      active = false;
    };
  }, []);

  // Keep photo array sized to selected frame's required count
  useEffect(() => {
    if (!selectedFrame) return;
    setPhotos((prev) => {
      const targetLen = getRequiredPhotoCount(selectedFrame);
      if (prev.length === targetLen) return prev;
      return Array.from({ length: targetLen }, (_, idx) => prev[idx] || null);
    });
  }, [selectedFrame]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      stopCameraStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }, []);

  const clearTimers = useCallback(() => {
    captureRunRef.current += 1;
    if (countdownTimerRef.current) {
      clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  }, []);

  const turnOnCamera = useCallback(
    async (opts = {}) => {
      const support = checkCameraSupport();
      if (!support.supported) {
        setCameraError(support.message);
        return false;
      }
      setCameraBusy(true);
      setCameraError('');
      stopCamera();
      try {
        const stream = await startCameraStream({
          deviceId: opts.deviceId !== undefined ? opts.deviceId : selectedDeviceId,
          facingMode: opts.facingMode || facingMode,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraOn(true);
        const deviceList = await listVideoCameras();
        setCameras(deviceList);
        const activeTrack = stream.getVideoTracks?.()[0];
        const trackDeviceId = activeTrack?.getSettings?.()?.deviceId;
        if (trackDeviceId && !opts.deviceId) {
          setSelectedDeviceId(trackDeviceId);
        }
        return true;
      } catch (err) {
        setCameraError(err.message || 'Không thể bật camera.');
        setCameraOn(false);
        return false;
      } finally {
        setCameraBusy(false);
      }
    },
    [facingMode, selectedDeviceId, stopCamera],
  );

  // Auto-request browser camera once when entering Studio
  useEffect(() => {
    if (frameLoading || autoStartRef.current) return;
    autoStartRef.current = true;
    turnOnCamera();
  }, [frameLoading, turnOnCamera]);

  // Cleanup camera stream and timers on unmount
  useEffect(() => {
    return () => {
      clearTimers();
      stopCamera();
    };
  }, [clearTimers, stopCamera]);

  // Listen for fullscreen changes
  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const triggerShutter = useCallback(
    (slotIndex) => {
      if (!videoRef.current) {
        throw new Error('Camera chưa sẵn sàng.');
      }
      const dataUrl = captureFrameFromVideo(videoRef.current, { mirrored });
      playShutterSound();
      setFlashActive(true);
      flashTimerRef.current = setTimeout(() => setFlashActive(false), 180);
      setPhotos((prev) => {
        const next = Array.from({ length: requiredShots }, (_, idx) => prev[idx] || null);
        next[slotIndex] = dataUrl;
        return next;
      });
      setLatestCapture({ index: slotIndex });
      return dataUrl;
    },
    [mirrored, requiredShots],
  );

  const ensureServerSession = useCallback(async () => {
    const frameId = selectedFrame?.id;
    if (!frameId) return null;
    if (serverSession?.frame_id === frameId) return serverSession;
    if (sessionRequestRef.current?.frameId === frameId) return sessionRequestRef.current.promise;

    const request = { frameId };
    request.promise = photoboothService.startSession(frameId)
      .then((created) => {
        if (sessionRequestRef.current === request) setServerSession(created);
        return created;
      })
      .catch(() => null)
      .finally(() => {
        if (sessionRequestRef.current === request) sessionRequestRef.current = null;
      });
    sessionRequestRef.current = request;
    return request.promise;
  }, [selectedFrame, serverSession]);

  const runCountdownForSlots = useCallback(
    async (slotIndices) => {
      if (!selectedFrame) {
        toast('Vui lòng chọn khung ảnh trước khi chụp.', 'error');
        return;
      }
      if (!cameraOn) {
        const started = await turnOnCamera();
        if (!started) return;
      }

      clearTimers();
      const captureRun = captureRunRef.current;
      setCapturing(true);
      const session = ensureServerSession();
      if (countdownSeconds > 0) await session;
      if (captureRun !== captureRunRef.current) return;

      let queuePos = 0;

      const captureNext = () => {
        if (queuePos >= slotIndices.length) {
          setCapturing(false);
          setCountdownValue(null);
          setActiveSlotIndex(null);
          return;
        }
        const targetSlot = slotIndices[queuePos];
        setActiveSlotIndex(targetSlot);
        const capture = () => {
          setCountdownValue(null);
          try {
            triggerShutter(targetSlot);
          } catch (err) {
            toast(err.message || 'Không thể chụp ảnh từ camera.', 'error');
            setCapturing(false);
            setActiveSlotIndex(null);
            return;
          }
          queuePos += 1;
          if (countdownSeconds > 0 && queuePos < slotIndices.length) {
            countdownTimerRef.current = setTimeout(captureNext, 650);
          } else {
            setCapturing(false);
            setActiveSlotIndex(null);
          }
        };

        if (countdownSeconds === 0) {
          capture();
          return;
        }

        let remaining = countdownSeconds;
        setCountdownValue(remaining);

        const tick = () => {
          remaining -= 1;
          if (remaining > 0) {
            setCountdownValue(remaining);
            countdownTimerRef.current = setTimeout(tick, 1000);
          } else {
            capture();
          }
        };

        countdownTimerRef.current = setTimeout(tick, 1000);
      };

      captureNext();
    },
    [
      cameraOn,
      clearTimers,
      countdownSeconds,
      ensureServerSession,
      selectedFrame,
      toast,
      triggerShutter,
      turnOnCamera,
    ],
  );

  function cancelCapture() {
    clearTimers();
    setFlashActive(false);
    setCapturing(false);
    setCountdownValue(null);
    setActiveSlotIndex(null);
  }

  function handleShutter() {
    const emptyIndices = [];
    for (let i = 0; i < requiredShots; i += 1) {
      if (!photos[i]) emptyIndices.push(i);
    }
    const targets =
      emptyIndices.length > 0 ? emptyIndices : Array.from({ length: requiredShots }, (_, i) => i);
    runCountdownForSlots(targets);
  }

  function handleRetakeSlot(slotIndex) {
    if (capturing) return;
    runCountdownForSlots([slotIndex]);
  }

  function handleResetAll() {
    cancelCapture();
    setPhotos(Array.from({ length: requiredShots }, () => null));
  }

  async function handleSwitchFacing() {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    setSelectedDeviceId('');
    setMirrored(nextFacing === 'user');
    if (cameraOn) {
      await turnOnCamera({ deviceId: '', facingMode: nextFacing });
    }
  }

  async function handleDeviceChange(event) {
    const nextDevice = event.target.value;
    setSelectedDeviceId(nextDevice);
    if (cameraOn) {
      await turnOnCamera({ deviceId: nextDevice });
    }
  }

  async function toggleFullscreen() {
    if (!stageRef.current?.requestFullscreen) {
      toast('Trình duyệt không hỗ trợ chế độ toàn màn hình.', 'error');
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await stageRef.current.requestFullscreen();
      }
    } catch {
      toast('Không thể chuyển chế độ toàn màn hình.', 'error');
    }
  }

  const capturedCount = photos.filter(Boolean).length;
  const allCaptured = requiredShots > 0 && capturedCount >= requiredShots;
  const manualCapture = countdownSeconds === 0;
  let shutterLabel = allCaptured ? 'Chụp lại' : `Chụp tiếp (${requiredShots - capturedCount})`;
  if (capturedCount === 0) shutterLabel = `Bắt đầu chụp (${requiredShots} ảnh)`;
  if (manualCapture) shutterLabel = capturedCount === 0 ? 'Chụp ảnh' : 'Chụp tiếp';

  async function handleProceedToResult() {
    if (!selectedFrame || !allCaptured) return;
    const activeSession = await ensureServerSession();
    const frozenFrame = activeSession?.frame_config_snapshot
      ? {
          ...selectedFrame,
          frame_url: activeSession.frame_config_snapshot.frame_url || selectedFrame.frame_url,
          layout_config: normalizeLayoutConfig(
            activeSession.frame_config_snapshot.layout_config || selectedFrame.layout_config,
            selectedFrame.canvas_width,
            selectedFrame.canvas_height,
          ),
        }
      : selectedFrame;

    saveActivePhotoSession({
      sessionId: activeSession?.id || null,
      sessionToken: activeSession?.session_token || null,
      frame: frozenFrame,
      filterId,
      photos: photos.slice(0, requiredShots),
      slotAssignments: Array.from({ length: requiredShots }, () => null),
      completedReported: false,
      createdAt: Date.now(),
    });
    stopCamera();
    navigate('/photobooth/result');
  }

  return (
    <div className="pb-kiosk-wall pb-studio-kiosk" ref={stageRef}>
      {/* Floating minimal top utility bar */}
      <header className="pb-kiosk-topbar">
        <div className="pb-kiosk-topbar-left">
          <Link to="/photobooth" className="pb-kiosk-pill-btn">
            <Icon name="arrow-left" />
            <span>Thoát buồng chụp</span>
          </Link>
        </div>

        <div className="pb-kiosk-topbar-right">
          {cameras.length > 1 && (
            <select
              aria-label="Chọn camera"
              className="pb-kiosk-select"
              value={selectedDeviceId}
              onChange={handleDeviceChange}
              disabled={capturing}
            >
              {cameras.map((cam) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {cam.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="pb-kiosk-icon-btn pb-hud-mobile-only"
            onClick={handleSwitchFacing}
            disabled={capturing || frameLoading}
            title="Đổi camera trước/sau"
          >
            <Icon name="rotate" />
          </button>
          <button
            type="button"
            className="pb-kiosk-icon-btn"
            onClick={toggleFullscreen}
            title="Toàn màn hình"
            aria-label="Toàn màn hình"
          >
            <Icon name={isFullscreen ? 'compress' : 'expand'} />
          </button>
        </div>
      </header>

      <main className="pb-kiosk-stage">
        {frameError && (
          <div className="pb-alert-banner pb-kiosk-alert" role="alert">
            <Icon name="circle-exclamation" />
            <span>{frameError}</span>
          </div>
        )}

        {/* LOOK [RECESSED CAMERA LENS] HERE */}
        <div className="pb-booth-sign" aria-label="Nhìn vào ống kính máy ảnh">
          <span className="pb-booth-sign-word">NHÌN</span>
          <div
            className={`pb-booth-lens-housing ${cameraOn ? 'is-live' : ''} ${capturing ? 'is-recording' : ''}`}
          >
            <img
              src={r2AssetUrl('optimized/photobooth-booth-lens.webp?v=3')}
              alt="Ống kính buồng chụp"
              className="pb-booth-lens-img"
              draggable="false"
            />
            <span className="pb-booth-lens-led" aria-hidden="true" />
          </div>
          <span className="pb-booth-sign-word">ĐÂY</span>
        </div>

        {/* Borderless Wide Live Monitor with Photorealistic Green Wood Frame Cutout Overlay */}
        <div className="pb-capture-row">
          <div className="pb-booth-monitor-bezel">
            <div className="pb-booth-screen">
              <div className="pb-booth-screen-viewport">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`pb-video ${mirrored ? 'is-mirrored' : ''} ${cameraOn ? 'is-live' : ''}`}
                  style={{ filter: activeFilter.cssFilter }}
                />

                {cameraOn && activeFilter.tint && (
                  <div
                    className="pb-video-tint"
                    style={{ backgroundColor: activeFilter.tint }}
                    aria-hidden="true"
                  />
                )}

                {/* Top-left subtle clear/close button inside monitor (matches reference image X) */}
                {capturedCount > 0 && !capturing && (
                  <button
                    type="button"
                    className="pb-screen-clear-x"
                    onClick={handleResetAll}
                    title="Xóa tất cả ảnh đã chụp"
                    aria-label="Xóa tất cả ảnh đã chụp"
                  >
                    <Icon name="xmark" />
                  </button>
                )}

                {/* Top-right shot counter inside monitor */}
                <div className="pb-screen-counter" aria-live="polite">
                  <span>
                    Đã chụp {capturedCount} / {requiredShots} ảnh
                  </span>
                </div>

                {frameLoading ? (
                  <div className="pb-camera-off-state">
                    <Loader text="Đang chuẩn bị buồng chụp…" />
                  </div>
                ) : (
                  !cameraOn && (
                    <div className="pb-camera-off-state">
                      <Icon name={cameraError ? 'video-slash' : 'camera'} />
                      <h2>{cameraError ? 'Không thể truy cập camera' : 'Đang mở camera…'}</h2>
                      <p>
                        {cameraError ||
                          'Cho phép trình duyệt dùng camera để bắt đầu chụp.'}
                      </p>
                      {cameraError && (
                        <button
                          type="button"
                          className="btn btn-gold"
                          disabled={cameraBusy}
                          onClick={() => turnOnCamera()}
                        >
                          <Icon name="camera" />{' '}
                          {cameraBusy ? 'Đang mở camera…' : 'Thử bật lại camera'}
                        </button>
                      )}
                    </div>
                  )
                )}

                {countdownValue !== null && (
                  <div className="pb-countdown-overlay" role="status" aria-live="assertive">
                    <span className="pb-countdown-slot">
                      Tấm {(activeSlotIndex ?? 0) + 1} / {requiredShots}
                    </span>
                    <strong className="pb-countdown-number" key={countdownValue}>
                      {countdownValue}
                    </strong>
                  </div>
                )}

                {flashActive && <div className="pb-shutter-flash" aria-hidden="true" />}

              </div>

              {/* Real 45-degree mitered green wood frame cutout overlay (9-slice border-image keeps exact 45° corners at any width) */}
              <div className="pb-booth-wood-overlay" aria-hidden="true" />
            </div>
          </div>
          <div
            className="pb-capture-tray"
            ref={captureTrayRef} tabIndex={0} role="region"
            aria-label="Khay ảnh vừa chụp"
          >
            {Array.from({ length: requiredShots }, (_, idx) => {
              const shot = photos[idx];
              const isCurrent = activeSlotIndex === idx;
              return (
                <button
                  key={idx} data-photo-index={idx}
                  type="button"
                  className={`pb-strip-slot ${shot ? 'is-filled' : ''} ${isCurrent ? 'is-capturing' : ''}`}
                  disabled={capturing || !selectedFrame}
                  onClick={() => handleRetakeSlot(idx)}
                  title={
                    shot ? `Bấm để chụp lại ảnh #${idx + 1}` : `Bấm để chụp ảnh #${idx + 1}`
                  }
                >
                  {shot ? (
                    <>
                      <img
                        src={shot}
                        alt={`Ảnh chụp số ${idx + 1}`}
                        style={{ filter: activeFilter.cssFilter }}
                      />
                      <span className="pb-strip-retake-badge">
                        <Icon name="rotate-left" />
                      </span>
                    </>
                  ) : (
                    <span className="pb-strip-empty-num">
                      {isCurrent ? '•••' : idx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Single-Row Kiosk Control Dock directly below the monitor */}
        <div className="pb-booth-dock pb-booth-dock-single">
          <div className="pb-timer-group" role="group" aria-label="Thời gian đếm ngược">
            <div className="pb-seg-buttons">
              {COUNTDOWN_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={capturing}
                  aria-pressed={countdownSeconds === sec}
                  className={`pb-seg-btn ${countdownSeconds === sec ? 'active' : ''}`}
                  onClick={() => setCountdownSeconds(sec)}
                >
                  {sec === 0 ? 'Chụp luôn' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="pb-dock-filters-inline" role="radiogroup" aria-label="Chọn bộ lọc màu">
            {PHOTOBOOTH_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={filterId === item.id}
                className={`pb-filter-pill ${filterId === item.id ? 'active' : ''}`}
                onClick={() => setFilterId(item.id)}
              >
                <span
                  className="pb-filter-swatch"
                  style={{
                    filter: item.cssFilter,
                    background:
                      item.tint || 'linear-gradient(135deg, #1d3c2b 0%, #d8e0dc 100%)',
                  }}
                />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="pb-shutter-actions">
            {capturing ? (
              <button
                type="button"
                className="btn btn-danger pb-dock-cta pb-shutter-stop-btn"
                onClick={cancelCapture}
                aria-label="Dừng chụp"
              >
                <Icon name="stop" />
                <span className="pb-shutter-label">Dừng chụp</span>
              </button>
            ) : !(manualCapture && allCaptured) && (
              <button
                type="button"
                className="btn btn-gold pb-shutter-btn pb-dock-cta"
                disabled={!selectedFrame}
                onClick={handleShutter}
                aria-label={shutterLabel}
              >
                <Icon name="camera" />
                <span className="pb-shutter-label">{shutterLabel}</span>
              </button>
            )}

            {allCaptured && !capturing && (
              <button
                type="button"
                className="btn pb-kiosk-proceed-btn pb-dock-cta"
                onClick={handleProceedToResult}
              >
                <span>Điền ảnh vào khung</span>
                <Icon name="arrow-right" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
