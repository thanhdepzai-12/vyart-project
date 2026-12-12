import {
  clearPersistedCatalog,
  findProductInCachedLists,
  isCatalogResource,
  readPersistedCatalog,
  writePersistedCatalog,
} from './catalogCache';

const defaultBase = 'http://localhost:8000/api/v1';
const publicReads = new Map();
const freshFor = 15000;
const keepFor = 120000;

export function isPublicResource(path) {
  return /^\/(?:products(?:\/[^/?]+)?|brands|categories|software|photobooth\/(?:categories|frames(?:\/[^/?]+)?))(?:\?|$)/.test(
    path || '',
  ) && !/^\/products\/version(?:\?|$)/.test(path || '');
}

export function readPublicResource(path) {
  const cached = publicReads.get(path);
  if (cached?.response) {
    if (isCatalogResource(path) || Date.now() - cached.updatedAt < keepFor) {
      return cached.response;
    }
  }
  if (isCatalogResource(path)) {
    const persisted = readPersistedCatalog(path);
    if (persisted?.response) {
      publicReads.set(path, {
        response: persisted.response,
        updatedAt: persisted.updatedAt,
        version: persisted.version || persisted.response?.catalog_version || null,
        fromPersistent: true,
        request: null,
      });
      return persisted.response;
    }
  }
  return null;
}

export function readPublicResourceEntry(path) {
  readPublicResource(path);
  return publicReads.get(path) || null;
}

export function writePublicResource(path, response) {
  if (!isPublicResource(path) || !response) return;
  const version = response?.catalog_version || null;
  if (publicReads.size >= 60 && !publicReads.has(path)) {
    publicReads.delete(publicReads.keys().next().value);
  }
  publicReads.set(path, {
    response,
    updatedAt: Date.now(),
    version,
    fromPersistent: false,
    request: null,
  });
  if (isCatalogResource(path)) {
    writePersistedCatalog(path, response, version);
  }
}

export function clearPublicResources(path) {
  if (path) {
    publicReads.delete(path);
    if (isCatalogResource(path)) clearPersistedCatalog(path);
  } else {
    publicReads.clear();
    clearPersistedCatalog();
  }
}

export function findCachedProductPreview(id, type) {
  return findProductInCachedLists(id, type, publicReads);
}

export function requestPublicResource(path, { force = false } = {}) {
  if (!isPublicResource(path)) return apiRequest(path);
  const existing = publicReads.get(path);
  if (!force && existing?.request) return existing.request;
  if (!force) {
    const cachedResponse = readPublicResource(path);
    const current = publicReads.get(path);
    if (cachedResponse && current && (isCatalogResource(path) || Date.now() - current.updatedAt < freshFor)) {
      return Promise.resolve(cachedResponse);
    }
  }

  const entry = { ...(publicReads.get(path) || {}) };
  publicReads.delete(path);
  if (publicReads.size >= 60) publicReads.delete(publicReads.keys().next().value);
  publicReads.set(path, entry);
  entry.request = apiRequest(path, force ? { cache: 'no-store' } : {})
    .then((response) => {
      entry.response = response;
      entry.updatedAt = Date.now();
      entry.version = response?.catalog_version || null;
      entry.fromPersistent = false;
      if (isCatalogResource(path)) {
        writePersistedCatalog(path, response, entry.version);
      }
      return response;
    })
    .finally(() => {
      entry.request = null;
      if (!entry.response && publicReads.get(path) === entry) publicReads.delete(path);
    });
  return entry.request;
}

/**
 * Fetch fresh catalog response directly from server bypassing browser HTTP cache,
 * without overwriting the currently displayed cache entry until caller commits it.
 */
export function fetchStagedPublicResource(path, { signal } = {}) {
  return apiRequest(path, { cache: 'no-store', signal });
}

export function getApiBaseUrl() {
  return (import.meta.env.VITE_API_BASE_URL || defaultBase).replace(/\/+$/, '');
}

function readXsrfCookie() {
  const value =
    typeof document === 'undefined'
      ? null
      : document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)?.[1];
  return value ? decodeURIComponent(value) : '';
}

export class ApiError extends Error {
  constructor(message, { status = 0, errors = null, data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.data = data;
  }
}

async function send(url, options) {
  try {
    return await fetch(url, { credentials: 'include', ...options });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Không thể kết nối đến máy chủ MYFCam.');
  }
}

async function refreshCsrf() {
  const base = new URL(getApiBaseUrl(), window.location.origin);
  const root = base.pathname.replace(/\/api\/v1$/, '');
  const response = await send(new URL(root + '/sanctum/csrf-cookie', base), {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok)
    throw new ApiError('Không thể khởi tạo phiên đăng nhập.', { status: response.status });
}

export async function apiRequest(
  path,
  { method = 'GET', body, isFormData = false, headers = {}, signal, cache } = {},
) {
  const upperMethod = method.toUpperCase();
  const unsafe = !['GET', 'HEAD'].includes(upperMethod);
  const finalHeaders = { Accept: 'application/json', ...headers };
  const asForm = isFormData || (typeof FormData !== 'undefined' && body instanceof FormData);
  let payload = body;
  if (body !== undefined && !asForm) {
    finalHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  async function request() {
    const xsrf = unsafe ? readXsrfCookie() : '';
    const requestHeaders = xsrf ? { ...finalHeaders, 'X-XSRF-TOKEN': xsrf } : finalHeaders;
    const opts = {
      method: upperMethod,
      headers: requestHeaders,
      body: payload,
      signal,
    };
    if (cache) opts.cache = cache;
    return send(getApiBaseUrl() + path, opts);
  }

  if (unsafe && !readXsrfCookie()) await refreshCsrf();
  let response = await request();
  if (unsafe && response.status === 419) {
    await refreshCsrf();
    response = await request();
  }

  if (unsafe && response.ok && !['/cart', '/cart/merge'].includes(path)) clearPublicResources();
  if (response.status === 204) return { success: true, data: null };
  const parsed = await response.json().catch(() => null);
  if (!response.ok || !parsed) {
    const initialProfile = upperMethod === 'GET' && path === '/profile';
    if (response.status === 401 && !initialProfile && typeof window !== 'undefined') {
      clearPublicResources();
      window.dispatchEvent(new Event('myfcam:session-expired'));
    }
    const fallback = {
      401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      403: 'Bạn không có quyền thực hiện thao tác này.',
      419: 'Phiên đã hết hạn. Vui lòng tải lại trang và thử lại.',
      429: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
    };
    throw new ApiError(
      Object.values(parsed?.errors || {}).flat()[0] ||
        parsed?.message ||
        fallback[response.status] ||
        `Yêu cầu thất bại (HTTP ${response.status}).`,
      {
        status: response.status,
        errors: parsed?.errors || null,
        data: parsed?.data || null,
      },
    );
  }
  return parsed;
}

export function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  return search.size ? `?${search}` : '';
}
