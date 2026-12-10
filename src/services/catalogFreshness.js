import {
  apiRequest,
  fetchStagedPublicResource,
  writePublicResource,
  clearPublicResources,
} from './apiClient';
import { computeCatalogFingerprint } from './catalogCache';

const DEFAULT_POLL_MS = 30000;
const VISIBILITY_MIN_GAP_MS = 2000;

export function getCatalogPollIntervalMs() {
  const configured = Number(import.meta.env?.VITE_CATALOG_POLL_INTERVAL_MS);
  return Number.isFinite(configured) && configured >= 5000 ? configured : DEFAULT_POLL_MS;
}

const listeners = new Set();
const views = new Map();

let state = {
  visible: false,
  version: null,
  refreshing: false,
  error: '',
};

let dismissedVersion = null;
let pendingVersion = null;
let checkSeq = 0;
let refreshSeq = 0;
let pollTimer = null;
let mountCheckTimer = null;
let lastVersionCheckAt = 0;
let listenersAttached = false;

function emit() {
  const snapshot = { ...state };
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function setState(patch) {
  state = { ...state, ...patch };
  emit();
}

export function getCatalogFreshnessState() {
  return { ...state };
}

export function subscribeCatalogFreshness(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isTabVisible() {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

function handleVisibilityOrOnline() {
  if (!views.size || !isTabVisible()) return;
  if (Date.now() - lastVersionCheckAt < VISIBILITY_MIN_GAP_MS) return;
  void checkCatalogVersion();
}

function attachGlobalListeners() {
  if (listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') return;
  listenersAttached = true;
  document.addEventListener('visibilitychange', handleVisibilityOrOnline);
  window.addEventListener('focus', handleVisibilityOrOnline);
  window.addEventListener('online', handleVisibilityOrOnline);
}

function detachGlobalListeners() {
  if (!listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') return;
  listenersAttached = false;
  document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
  window.removeEventListener('focus', handleVisibilityOrOnline);
  window.removeEventListener('online', handleVisibilityOrOnline);
}

function startPollingIfNeeded() {
  if (!views.size || pollTimer !== null || typeof window === 'undefined') return;
  attachGlobalListeners();
  pollTimer = window.setInterval(() => {
    if (isTabVisible() && views.size > 0 && !state.refreshing) {
      void checkCatalogVersion();
    }
  }, getCatalogPollIntervalMs());
}

function stopPollingIfIdle() {
  if (views.size > 0) return;
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (mountCheckTimer !== null) {
    clearTimeout(mountCheckTimer);
    mountCheckTimer = null;
  }
  detachGlobalListeners();
  if (state.visible && !state.refreshing) {
    setState({ visible: false, error: '' });
  }
}

export function registerCatalogView(id, descriptor) {
  views.set(id, descriptor);
  startPollingIfNeeded();

  // If a view rendered synchronously from cached data, schedule one coalesced
  // background check so stale persistent cache is discovered promptly without
  // blocking initial paint or auto-mutating the displayed list.
  if (descriptor.fromCache && typeof window !== 'undefined') {
    if (mountCheckTimer !== null) clearTimeout(mountCheckTimer);
    mountCheckTimer = window.setTimeout(() => {
      mountCheckTimer = null;
      if (views.size > 0 && isTabVisible() && !state.refreshing) {
        void checkCatalogVersion();
      }
    }, 150);
  }

  return () => {
    views.delete(id);
    stopPollingIfIdle();
  };
}

export async function fetchServerCatalogVersion() {
  const payload = await apiRequest('/products/version', { cache: 'no-store' });
  return payload?.data?.version || payload?.version || null;
}

export async function checkCatalogVersion() {
  if (!views.size || state.refreshing) return { changed: false };
  const activeViews = [...views.values()].filter((view) => Boolean(view.path && view.getDisplayedResponse?.()));
  if (!activeViews.length) return { changed: false };

  // Require at least one displayed view with a known catalog version before comparing
  // so first-time cold loads or legacy responses without versions never trigger false alerts.
  const viewsWithVersion = activeViews.filter(
    (view) => typeof view.getDisplayedResponse?.()?.catalog_version === 'string',
  );
  if (!viewsWithVersion.length) return { changed: false };

  const seq = ++checkSeq;
  lastVersionCheckAt = Date.now();

  let serverVersion = null;
  try {
    serverVersion = await fetchServerCatalogVersion();
  } catch {
    return { changed: false, error: true };
  }

  if (seq !== checkSeq || !serverVersion) {
    return { changed: false };
  }

  const staleViews = viewsWithVersion.filter(
    (view) => view.getDisplayedResponse()?.catalog_version !== serverVersion,
  );
  if (!staleViews.length) {
    return { changed: false };
  }

  if (serverVersion === dismissedVersion) {
    return { changed: false };
  }

  if (state.visible && serverVersion === pendingVersion) {
    return { changed: true, coalesced: true };
  }

  // Server version differs -> inspect actual payloads for affected displayed views in background.
  const uniquePaths = [...new Set(staleViews.map((view) => view.path))];
  const stagedByPath = new Map();

  try {
    const results = await Promise.all(
      uniquePaths.map(async (path) => {
        try {
          const response = await fetchStagedPublicResource(path);
          return [path, { ok: true, response }];
        } catch (error) {
          if (error?.status === 404) {
            return [path, { ok: false, notFound: true, error }];
          }
          throw error;
        }
      }),
    );
    if (seq !== checkSeq) {
      return { changed: false, stale: true };
    }
    for (const [path, outcome] of results) {
      stagedByPath.set(path, outcome);
    }
  } catch {
    return { changed: false, error: true };
  }

  let hasRealChange = false;
  for (const view of staleViews) {
    const currentResponse = view.getDisplayedResponse?.();
    const outcome = stagedByPath.get(view.path);
    if (!currentResponse || !outcome) continue;
    if (outcome.notFound) {
      hasRealChange = true;
      break;
    }
    if (computeCatalogFingerprint(currentResponse) !== computeCatalogFingerprint(outcome.response)) {
      hasRealChange = true;
      break;
    }
  }

  if (!hasRealChange) {
    // Unrelated catalog write (e.g. another category/page): silently advance view versions.
    for (const view of staleViews) {
      const outcome = stagedByPath.get(view.path);
      if (outcome?.ok && outcome.response) {
        writePublicResource(view.path, outcome.response);
        view.syncVersion?.(outcome.response.catalog_version || serverVersion);
      }
    }
    return { changed: false };
  }

  pendingVersion = serverVersion;
  setState({
    visible: true,
    version: serverVersion,
    refreshing: false,
    error: '',
  });
  return { changed: true, version: serverVersion };
}

export function dismissCatalogUpdate() {
  if (state.version) {
    dismissedVersion = state.version;
  }
  setState({ visible: false, error: '' });
}

export async function applyCatalogRefresh() {
  if (state.refreshing) return false;

  const activeViews = [...views.values()].filter((view) => Boolean(view.path));
  if (!activeViews.length) {
    setState({ visible: false, refreshing: false, error: '' });
    return true;
  }

  const seq = ++refreshSeq;
  checkSeq += 1;
  setState({ refreshing: true, error: '' });

  const scrollX = typeof window !== 'undefined' ? window.scrollX : 0;
  const scrollY = typeof window !== 'undefined' ? window.scrollY : 0;
  const uniquePaths = [...new Set(activeViews.map((view) => view.path))];

  try {
    const entries = await Promise.all(
      uniquePaths.map(async (path) => {
        try {
          const response = await fetchStagedPublicResource(path);
          return [path, { ok: true, response }];
        } catch (error) {
          if (error?.status === 404) {
            return [path, { ok: false, notFound: true, error }];
          }
          throw error;
        }
      }),
    );

    if (seq !== refreshSeq) {
      return false;
    }

    const freshByPath = new Map(entries);
    let newestVersion = state.version || pendingVersion || null;

    for (const [path, outcome] of freshByPath.entries()) {
      if (outcome.ok) {
        writePublicResource(path, outcome.response);
        if (outcome.response?.catalog_version) {
          newestVersion = outcome.response.catalog_version;
        }
      } else if (outcome.notFound) {
        clearPublicResources(path);
      }
    }

    for (const view of activeViews) {
      const outcome = freshByPath.get(view.path);
      if (!outcome) continue;
      if (outcome.ok) {
        view.applyResponse?.(outcome.response);
      } else if (outcome.notFound) {
        view.applyError?.(outcome.error);
      }
    }

    pendingVersion = null;
    dismissedVersion = null;
    setState({
      visible: false,
      version: newestVersion,
      refreshing: false,
      error: '',
    });

    if (typeof window !== 'undefined') {
      const restoreScroll = () => {
        const maxScroll = Math.max(
          0,
          (document.documentElement?.scrollHeight || 0) - window.innerHeight,
        );
        window.scrollTo({
          left: scrollX,
          top: Math.min(scrollY, maxScroll),
          behavior: 'instant',
        });
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(restoreScroll);
      } else {
        restoreScroll();
      }
    }

    return true;
  } catch {
    if (seq !== refreshSeq) {
      return false;
    }
    setState({
      visible: true,
      refreshing: false,
      error: 'Không thể làm mới lúc này. Vui lòng thử lại.',
    });
    return false;
  }
}

export function resetCatalogFreshnessForTests() {
  views.clear();
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (mountCheckTimer !== null) {
    clearTimeout(mountCheckTimer);
    mountCheckTimer = null;
  }
  detachGlobalListeners();
  dismissedVersion = null;
  pendingVersion = null;
  checkSeq = 0;
  refreshSeq = 0;
  lastVersionCheckAt = 0;
  state = { visible: false, version: null, refreshing: false, error: '' };
  emit();
}
