import { useEffect, useMemo, useRef, useState } from 'react';
import SvgIcon from '../components/SvgIcon';
import BoothHeader from '../components/BoothHeader';
import { revealTrayPhoto } from '../../../../src/photobooth/photoTray';
import {
  COUNTDOWN_OPTIONS,
  DEFAULT_CAPTURE_COUNT,
  PHOTOBOOTH_FILTERS,
  getFilterById,
  getRequiredPhotoCount,
} from '../utils/composer';
import {
  captureFrameFromVideo,
  listVideoCameras,
  startCameraStream,
  stopCameraStream,
} from '../utils/camera';
import { playShutterSound } from '../utils/composer';

export default function BoothStudio({
  selectedFrame,
  config,
  isFullscreen,
  onToggleFullscreen,
  onBackHome,
  onProceedToResult,
  captureCount,
  initialPhotos,
  onCapturePhoto,
  allowRetake = !onCapturePhoto,
  sampleCapture,
  station,
}) {
  const requiredCount = captureCount || (selectedFrame ? getRequiredPhotoCount(selectedFrame) : DEFAULT_CAPTURE_COUNT);

  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(() => {
    try {
      return window.localStorage.getItem('myfcam_preferred_camera_id') || '';
    } catch {
      return '';
    }
  });
  const [refreshingDevices, setRefreshingDevices] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [mirrored, setMirrored] = useState(true);

  const [countdownSeconds, setCountdownSeconds] = useState(
    Number(config?.branding?.defaultCountdown ?? 3),
  );
  const [filterId, setFilterId] = useState('original');
  const latestFilterRef = useRef('original');
  const [photos, setPhotos] = useState(() => Array.from({ length: requiredCount }, (_, index) => initialPhotos?.[index] || null));
  const captureTrayRef = useRef(null);
  const [latestCapture, setLatestCapture] = useState(null);
  useEffect(() => {
    if (latestCapture) revealTrayPhoto(captureTrayRef.current, latestCapture.index);
  }, [latestCapture]);
  const [usingSamples, setUsingSamples] = useState(false);

  const [isShooting, setIsShooting] = useState(false);
  const [countdownValue, setCountdownValue] = useState(null);
  const [activeShotIndex, setActiveShotIndex] = useState(null);
  const [flashActive, setFlashActive] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cameraRunRef = useRef(0);
  const captureRunRef = useRef(0);

  const activeFilter = useMemo(() => getFilterById(filterId), [filterId]);

  async function refreshCameraList(preferredId = '') {
    setRefreshingDevices(true);
    try {
      const list = await listVideoCameras();
      setCameras(list);
      if (preferredId && list.some((c) => c.deviceId === preferredId)) {
        setSelectedDeviceId(preferredId);
      } else if (!selectedDeviceId && list.length > 0) {
        setSelectedDeviceId(list[0].deviceId);
      }
      return list;
    } finally {
      setRefreshingDevices(false);
    }
  }

  async function initCamera(deviceId = '') {
    const cameraRun = ++cameraRunRef.current;
    setCameraError('');
    setCameraReady(false);
    stopCameraStream(streamRef.current);
    streamRef.current = null;

    try {
      const stream = await startCameraStream({ deviceId });
      if (cameraRun !== cameraRunRef.current) {
        stopCameraStream(stream);
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      if (cameraRun !== cameraRunRef.current) return;
      setCameraReady(true);
      const trackSettings = stream.getVideoTracks()[0]?.getSettings?.();
      const activeId = deviceId || trackSettings?.deviceId || '';
      const list = await refreshCameraList(activeId);
      if (!activeId && list.length > 0) {
        setSelectedDeviceId(list[0].deviceId);
      }
    } catch (err) {
      if (cameraRun !== cameraRunRef.current) return;
      setCameraError(err?.message || 'Không thể khởi động camera.');
      // Still list all connected cameras/capture cards so user can pick another device immediately!
      await refreshCameraList(deviceId);
    }
  }

  useEffect(() => {
    initCamera(selectedDeviceId);
    const onDeviceChange = () => {
      refreshCameraList();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', onDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
      cameraRunRef.current += 1;
      captureRunRef.current += 1;
      stopCameraStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  function handleCameraSwitch(nextDeviceId) {
    setSelectedDeviceId(nextDeviceId);
    try {
      window.localStorage.setItem('myfcam_preferred_camera_id', nextDeviceId);
    } catch {
      // ignore
    }
    initCamera(nextDeviceId);
  }

  function waitMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function runSingleCapture(slotIndex, captureRun, retake = false) {
    setActiveShotIndex(slotIndex);
    for (let sec = countdownSeconds; sec >= 1; sec -= 1) {
      if (captureRun !== captureRunRef.current) return false;
      setCountdownValue(sec);
      await waitMs(1000);
    }
    if (captureRun !== captureRunRef.current) return false;
    setCountdownValue(null);

    try {
      const dataUrl = usingSamples ? sampleCapture(slotIndex) : captureFrameFromVideo(videoRef.current, { mirrored });
      if (onCapturePhoto) await onCapturePhoto(slotIndex, dataUrl, retake);
      if (captureRun !== captureRunRef.current) return false;
      playShutterSound();
      setFlashActive(true);
      setTimeout(() => setFlashActive(false), 180);
      setPhotos((prev) => {
        const next = [...prev];
        next[slotIndex] = dataUrl;
        return next;
      });
      setLatestCapture({ index: slotIndex });
      return dataUrl;
    } catch (err) {
      setCameraError(err?.message || 'Lỗi khi chụp ảnh.');
      return false;
    }
  }

  async function handleStartSequence() {
    if ((!cameraReady && !usingSamples) || isShooting) return;
    const captureRun = ++captureRunRef.current;
    setIsShooting(true);
    setCameraError('');

    const capturedPhotos = [...photos];
    const openSlots = capturedPhotos.flatMap((photo, index) => (photo ? [] : [index]));
    const indicesToShoot = countdownSeconds === 0 ? openSlots.slice(0, 1) : openSlots;

    for (let i = 0; i < indicesToShoot.length; i += 1) {
      if (captureRun !== captureRunRef.current) return;
      const slotIndex = indicesToShoot[i];
      const photo = await runSingleCapture(slotIndex, captureRun);
      if (!photo) break;
      capturedPhotos[slotIndex] = photo;
      if (i < indicesToShoot.length - 1) {
        await waitMs(650);
      }
    }

    if (captureRun !== captureRunRef.current) return;
    if (capturedPhotos.every(Boolean)) {
      if (capturedPhotos.length > 4) await waitMs(450);
      if (captureRun !== captureRunRef.current) return;
      finishCapture();
      onProceedToResult({ frame: selectedFrame, photos: capturedPhotos, filterId: latestFilterRef.current });
      return;
    }
    finishCapture();
  }

  function finishCapture() {
    setActiveShotIndex(null);
    setCountdownValue(null);
    setIsShooting(false);
  }

  async function retakePhoto(index) {
    if (!allowRetake || isShooting || !photos[index] || (!cameraReady && !usingSamples)) return;
    const run = ++captureRunRef.current;
    setIsShooting(true);
    setCameraError('');
    await runSingleCapture(index, run, true);
    if (run === captureRunRef.current) finishCapture();
  }

  function handleStopSequence() {
    captureRunRef.current += 1;
    finishCapture();
  }

  const capturedCount = photos.filter(Boolean).length;

  const cameraControls = (
    <>
      {cameras.length > 1 && (
        <select aria-label="Chọn camera" className="pb-kiosk-select" value={selectedDeviceId}
          onChange={(event) => handleCameraSwitch(event.target.value)} disabled={isShooting}>
          {cameras.map((camera) => <option key={camera.deviceId} value={camera.deviceId}>{camera.label}</option>)}
        </select>
      )}
      <button type="button" className="pb-kiosk-icon-btn" title="Quét lại camera" aria-label="Quét lại camera"
        onClick={() => refreshCameraList(selectedDeviceId)} disabled={isShooting || refreshingDevices}>
        <SvgIcon name="camera" />
      </button>
      <button type="button" className="pb-kiosk-icon-btn" title="Lật gương" aria-label="Lật gương"
        aria-pressed={mirrored} onClick={() => setMirrored(!mirrored)} disabled={isShooting}>
        <SvgIcon name="refresh" />
      </button>
      <button type="button" className="pb-kiosk-icon-btn" aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
        onClick={onToggleFullscreen}>
        <SvgIcon name={isFullscreen ? 'compress' : 'expand'} />
      </button>
    </>
  );

  return (
    <div className={`pb-desktop-kiosk pb-kiosk-wall pb-studio-kiosk${station ? ' booth-shell booth-customer booth-studio-workspace' : ''}`}>
      {station ? <BoothHeader station={station} step={2} title="Buồng chụp">{cameraControls}</BoothHeader>
        : <header className="pb-kiosk-topbar">
          <div className="pb-kiosk-topbar-left">
            {onBackHome && <button type="button" className="pb-kiosk-pill-btn" onClick={onBackHome}>
              <SvgIcon name="arrow-left" /><span>Thoát buồng chụp</span>
            </button>}
          </div>
          <div className="pb-kiosk-topbar-right">{cameraControls}</div>
        </header>}

      <main id={station ? 'booth-content' : undefined} tabIndex={station ? -1 : undefined} className="pb-kiosk-stage">
        <div className="pb-capture-row">
          <div className="pb-booth-monitor-bezel">
            <div className="pb-booth-screen">
              <div className="pb-booth-screen-viewport">
                <video ref={videoRef} autoPlay playsInline muted
                  className={`pb-video ${mirrored ? 'is-mirrored' : ''} ${cameraReady ? 'is-live' : ''}`}
                  style={{ filter: activeFilter.cssFilter }} />
                {cameraReady && activeFilter.tint && (
                  <div className="pb-video-tint" style={{ backgroundColor: activeFilter.tint }} aria-hidden="true" />
                )}
                {capturedCount > 0 && !isShooting && !onCapturePhoto && (
                  <button type="button" className="pb-screen-clear-x" aria-label="Xóa tất cả ảnh đã chụp"
                    onClick={() => setPhotos(Array(requiredCount).fill(null))}><SvgIcon name="x" /></button>
                )}
                <div className="pb-screen-counter" aria-live="polite"><span>Đã chụp {capturedCount} / {requiredCount} ảnh</span></div>
                {(!cameraReady || cameraError || usingSamples) && (
                  <div className="pb-camera-off-state">
                    <SvgIcon name="camera" size={34} />
                    <h2>{usingSamples ? 'Camera mẫu' : cameraError ? 'Không thể truy cập camera' : 'Đang mở camera...'}</h2>
                    {cameraError && <>
                      <p>{cameraError}</p>
                      {!usingSamples && <button type="button" className="btn btn-gold" onClick={() => initCamera(selectedDeviceId)}>
                        <SvgIcon name="camera" /> Thử bật lại camera
                      </button>}
                    </>}
                    {sampleCapture && !usingSamples && (
                      <button type="button" className="btn btn-outline" onClick={() => setUsingSamples(true)}>
                        Dùng camera mẫu
                      </button>
                    )}
                  </div>
                )}
                {countdownValue !== null && (
                  <div className="pb-countdown-overlay" role="status" aria-live="assertive">
                    <span className="pb-countdown-slot">Tấm {(activeShotIndex ?? 0) + 1} / {requiredCount}</span>
                    <strong className="pb-countdown-number" key={countdownValue}>{countdownValue}</strong>
                  </div>
                )}
                {flashActive && <div className="pb-shutter-flash" aria-hidden="true" />}
              </div>
              <div className="pb-booth-wood-overlay" aria-hidden="true" />
            </div>
          </div>
          <div className="pb-capture-tray" ref={captureTrayRef} tabIndex={0} role="region"
            aria-label="Tiến độ chụp ảnh">
            {photos.map((photo, index) => (
              <button key={index} type="button" data-photo-index={index}
                disabled={!photo || !allowRetake || isShooting}
                aria-label={photo ? `Chụp lại ảnh số ${index + 1}` : `Ô ảnh số ${index + 1}`}
                onClick={() => void retakePhoto(index)}
                className={`pb-strip-slot ${photo ? 'is-filled' : ''} ${activeShotIndex === index ? 'is-capturing' : ''}`}>
                {photo ? (
                  <img src={photo} alt={`Ảnh chụp số ${index + 1}`} style={{ filter: activeFilter.cssFilter }} draggable={false} />
                ) : (
                  <span className="pb-strip-empty-num">{index + 1}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="pb-booth-dock pb-booth-dock-single">
          <div className="pb-timer-group" role="group" aria-label="Thời gian đếm ngược">
            {station && <span className="booth-control-label">Hẹn giờ</span>}
            <div className="pb-seg-buttons">
              {COUNTDOWN_OPTIONS.map((seconds) => (
                <button type="button" key={seconds} className={`pb-seg-btn ${countdownSeconds === seconds ? 'active' : ''}`}
                  aria-pressed={countdownSeconds === seconds} disabled={isShooting}
                  onClick={() => setCountdownSeconds(seconds)}>{seconds ? `${seconds}s` : 'Chụp luôn'}</button>
              ))}
            </div>
          </div>

          <div className="pb-dock-filters-inline" role="group" aria-label="Chọn bộ lọc màu">
            {station && <span className="booth-control-label">Màu ảnh</span>}
            {PHOTOBOOTH_FILTERS.map((filter) => (
              <button type="button" key={filter.id} className={`pb-filter-pill ${filterId === filter.id ? 'active' : ''}`}
                aria-pressed={filterId === filter.id} onClick={() => {
                  latestFilterRef.current = filter.id;
                  setFilterId(filter.id);
                }}>
                <span className="pb-filter-swatch" style={{ filter: filter.cssFilter, background: filter.tint || '#97aba0' }} />
                <span>{filter.label}</span>
              </button>
            ))}
          </div>

          <div className="pb-shutter-actions">
            {isShooting ? (
              <button type="button" className="btn btn-danger pb-dock-cta" onClick={handleStopSequence}>
                <SvgIcon name="x" /> Dừng chụp
              </button>
            ) : (
              <button type="button" className="btn btn-gold pb-dock-cta" disabled={!cameraReady && !usingSamples} onClick={handleStartSequence}>
                <SvgIcon name="camera" />
                {capturedCount > 0 ? 'Chụp tiếp' : countdownSeconds === 0 ? 'Chụp ảnh' : `Bắt đầu chụp (${requiredCount} ảnh)`}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
