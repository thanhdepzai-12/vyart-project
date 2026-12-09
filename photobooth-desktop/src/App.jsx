import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import LicenseScreen from './pages/LicenseScreen';
import BoothHome from './pages/BoothHome';
import BoothStudio from './pages/BoothStudio';
import BoothResult from './pages/BoothResult';
import PinDialog from './components/PinDialog';

const AdminConsole = lazy(() => import('./admin/AdminConsole'));

function hexToRgbTuple(hex) {
  const clean = String(hex || '#2ebd6b').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return '46, 189, 107';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [license, setLicense] = useState(null);
  const [config, setConfig] = useState(null);
  const [frames, setFrames] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stats, setStats] = useState(null);
  const [syncMeta, setSyncMeta] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [appVersion, setAppVersion] = useState('');

  // Navigation: 'home' | 'studio' | 'result' | 'admin'
  const [screen, setScreen] = useState('home');
  const [selectedFrame, setSelectedFrame] = useState(null);
  const [sessionPhotos, setSessionPhotos] = useState([]);
  const [sessionFilterId, setSessionFilterId] = useState('original');

  // Hidden Admin PIN Dialog
  const [pinDialogOpen, setPinDialogOpen] = useState(false);

  // Kiosk Idle Auto-Reset countdown banner (last 10 seconds)
  const [idleWarningSec, setIdleWarningSec] = useState(null);
  const lastActivityRef = useRef(Date.now());

  // 1. Bootstrap local state + silent online startup sync
  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const boot = await window.boothApi.bootstrap();
        if (!mounted) return;
        setLicense(boot.license);
        setConfig(boot.config);
        setFrames(boot.frames || []);
        setCategories(boot.categories || []);
        setStats(boot.stats || null);
        setSyncMeta(boot.syncMeta || null);
        setAppVersion(boot.appVersion || '');
        const fsRes = await window.boothApi.isFullscreen();
        if (mounted) setIsFullscreen(Boolean(fsRes?.isFullscreen));
      } finally {
        if (mounted) setBooting(false);
      }

      // Trigger non-blocking online license recheck & web frames sync
      if (mounted) setSyncing(true);
      try {
        const synced = await window.boothApi.startupSync();
        if (!mounted) return;
        if (synced.license) setLicense(synced.license);
        if (synced.frames) setFrames(synced.frames);
        if (synced.categories) setCategories(synced.categories);
        if (synced.syncMeta) setSyncMeta(synced.syncMeta);
      } catch {
        // Offline gracefully ignored
      } finally {
        if (mounted) setSyncing(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Apply customizable emerald-to-white aura color as CSS variables
  const auraColor = config?.branding?.auraColor || '#2ebd6b';
  const auraRgb = useMemo(() => hexToRgbTuple(auraColor), [auraColor]);

  useEffect(() => {
    document.documentElement.style.setProperty('--aura-color', auraColor);
    document.documentElement.style.setProperty('--aura-rgb', auraRgb);
  }, [auraColor, auraRgb]);

  // 3. Global hidden hotkey: Ctrl + Shift + A -> PIN dialog -> Admin
  useEffect(() => {
    function onKeyDown(e) {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        if (!license?.valid) return;
        e.preventDefault();
        if (screen === 'admin') return;
        setPinDialogOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [license?.valid, screen]);

  // 4. Kiosk Auto-Reset idle monitor (active only on Studio & Result screens)
  useEffect(() => {
    const enabled = Boolean(config?.kioskAutoResetEnabled);
    const totalSec = Math.max(15, Number(config?.kioskIdleSeconds || 75));
    const shouldWatch = license?.valid && enabled && (screen === 'studio' || screen === 'result') && !pinDialogOpen;

    if (!shouldWatch) {
      setIdleWarningSec(null);
      return undefined;
    }

    lastActivityRef.current = Date.now();
    const bump = () => {
      lastActivityRef.current = Date.now();
      setIdleWarningSec(null);
    };

    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));

    const interval = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - lastActivityRef.current) / 1000);
      const remaining = totalSec - elapsedSec;
      if (remaining <= 0) {
        setIdleWarningSec(null);
        setSessionPhotos([]);
        setSessionFilterId('original');
        setSelectedFrame(null);
        setScreen('home');
      } else if (remaining <= 10) {
        setIdleWarningSec(remaining);
      } else {
        setIdleWarningSec(null);
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      events.forEach((ev) => window.removeEventListener(ev, bump));
    };
  }, [config?.kioskAutoResetEnabled, config?.kioskIdleSeconds, license?.valid, screen, pinDialogOpen]);

  async function handleToggleFullscreen() {
    const res = await window.boothApi.toggleFullscreen();
    setIsFullscreen(Boolean(res?.isFullscreen));
  }

  function handleDataUpdated(patch) {
    if (patch.config) setConfig(patch.config);
    if (patch.license) setLicense(patch.license);
    if (patch.frames) setFrames(patch.frames);
    if (patch.categories) setCategories(patch.categories);
    if (patch.stats) setStats(patch.stats);
    if (patch.syncMeta) setSyncMeta(patch.syncMeta);
  }

  if (booting) {
    return (
      <div className="pb-stage pb-license-stage">
        <div className="pb-aura-layer" aria-hidden="true" />
        <div className="pb-boot-loader">Đang khởi động MYFCam Photo Booth...</div>
      </div>
    );
  }

  // Gate on License Key if not valid
  if (!license?.valid) {
    return (
      <LicenseScreen
        license={license}
        config={config}
        onActivated={(res) => {
          handleDataUpdated(res);
          setScreen('home');
        }}
      />
    );
  }

  if (screen === 'admin') {
    return (
      <Suspense fallback={<div className="pb-boot-loader" role="status">Đang mở Quản trị…</div>}>
        <AdminConsole
        config={config}
        license={license}
        frames={frames}
        categories={categories}
        stats={stats}
        syncMeta={syncMeta}
        appVersion={appVersion}
        externalAdminPin={config?.desktopPinManaged}
        onExitAdmin={() => setScreen('home')}
        onDataUpdated={handleDataUpdated}
        onLicenseCleared={(cleared) => {
          setLicense(cleared);
          setScreen('home');
        }}
        />
      </Suspense>
    );
  }

  return (
    <>
      {screen === 'home' && (
        <BoothHome
          frames={frames}
          config={config}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          syncing={syncing}
          onStartWithFrame={(frame) => {
            setSelectedFrame(frame);
            setSessionPhotos([]);
            setSessionFilterId('original');
            setScreen('studio');
          }}
        />
      )}

      {screen === 'studio' && (
        <BoothStudio
          selectedFrame={selectedFrame}
          config={config}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onBackHome={() => {
            setSessionPhotos([]);
            setScreen('home');
          }}
          onProceedToResult={({ frame, photos, filterId }) => {
            setSelectedFrame(frame);
            setSessionPhotos(photos);
            setSessionFilterId(filterId);
            setScreen('result');
          }}
        />
      )}

      {screen === 'result' && (
        <BoothResult
          frames={frames}
          categories={categories}
          initialFrame={selectedFrame}
          photos={sessionPhotos}
          initialFilterId={sessionFilterId}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onRetake={(frame) => {
            setSelectedFrame(frame);
            setSessionPhotos([]);
            setScreen('studio');
          }}
          onNewSession={() => {
            setSessionPhotos([]);
            setSessionFilterId('original');
            setSelectedFrame(null);
            setScreen('home');
          }}
          onPhotoSaved={(res) => {
            if (res?.stats) setStats(res.stats);
          }}
        />
      )}

      {idleWarningSec !== null && (
        <div className="pb-idle-toast" role="alert">
          <span>
            Không có thao tác — Tự động quay về màn hình Chào sau <strong>{idleWarningSec}s</strong>
          </span>
          <button
            type="button"
            className="pb-btn pb-btn-primary"
            onClick={() => {
              lastActivityRef.current = Date.now();
              setIdleWarningSec(null);
            }}
          >
            Tiếp tục chụp
          </button>
        </div>
      )}

      <PinDialog
        open={pinDialogOpen}
        managed={config?.desktopPinManaged}
        onClose={() => setPinDialogOpen(false)}
        onSuccess={() => {
          setPinDialogOpen(false);
          setScreen('admin');
        }}
      />
    </>
  );
}
