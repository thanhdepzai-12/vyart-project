const STORAGE_KEY = 'myfcam:catalog-cache:v1';
const MAX_ENTRIES = 36;
const DEFAULT_PERSIST_TTL_MS = 30 * 60 * 1000;

function getPersistTtlMs() {
  const configured = Number(import.meta.env?.VITE_CATALOG_CACHE_TTL_MS);
  return Number.isFinite(configured) && configured >= 10000 ? configured : DEFAULT_PERSIST_TTL_MS;
}

export function isCatalogResource(path) {
  return /^\/(?:products(?:\/[^/?]+)?|brands|categories)(?:\?|$)/.test(path || '') &&
    !/^\/products\/version(?:\?|$)/.test(path || '');
}

export function isProductCatalogPath(path) {
  return /^\/products(?:\/[^/?]+)?(?:\?|$)/.test(path || '') &&
    !/^\/products\/version(?:\?|$)/.test(path || '');
}

function getStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readEnvelope() {
  const storage = getStorage();
  if (!storage) return { version: null, entries: {} };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { version: null, entries: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object') {
      return { version: null, entries: {} };
    }
    return {
      version: typeof parsed.version === 'string' ? parsed.version : null,
      entries: parsed.entries || {},
    };
  } catch {
    return { version: null, entries: {} };
  }
}

function writeEnvelope(envelope) {
  const storage = getStorage();
  if (!storage) return;
  const entries = envelope.entries || {};
  const keys = Object.keys(entries);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => (entries[a]?.updatedAt || 0) - (entries[b]?.updatedAt || 0))
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((key) => delete entries[key]);
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: envelope.version ?? null, entries }));
  } catch {
    // Quota exceeded or private mode: prune oldest half and retry once silently
    try {
      const remaining = Object.keys(entries)
        .sort((a, b) => (entries[b]?.updatedAt || 0) - (entries[a]?.updatedAt || 0))
        .slice(0, Math.max(4, Math.floor(MAX_ENTRIES / 3)));
      const trimmed = {};
      for (const key of remaining) trimmed[key] = entries[key];
      storage.setItem(STORAGE_KEY, JSON.stringify({ version: envelope.version ?? null, entries: trimmed }));
    } catch {
      // Ignore storage write failures gracefully
    }
  }
}

function canonicalProductSlice(item) {
  if (!item || typeof item !== 'object') return item;
  return {
    id: item.id ?? null,
    sku: item.sku ?? null,
    slug: item.slug ?? null,
    title: item.title ?? null,
    description: item.description ?? null,
    category_id: item.category_id ?? null,
    brand_id: item.brand_id ?? null,
    brand: item.brand ?? null,
    collectionType: item.collectionType ?? null,
    currentPrice: item.currentPrice ?? null,
    oldPrice: item.oldPrice ?? null,
    rental_price: item.rental_price ?? null,
    rental_deposit: item.rental_deposit ?? null,
    condition: item.condition ?? null,
    isBestSeller: Boolean(item.isBestSeller),
    isOutOfStock: Boolean(item.isOutOfStock),
    is_active: item.is_active ?? true,
    purchases: item.purchases ?? 0,
    specifications: item.specifications ?? null,
    img: item.img ?? null,
    detail_img: item.detail_img ?? null,
    images: Array.isArray(item.images)
      ? item.images.map((img) => ({ id: img.id ?? null, url: img.url ?? null, card_url: img.card_url ?? null }))
      : [],
  };
}

/**
 * Compute a stable data-only fingerprint ignoring volatile headers/timestamps/pagination links.
 */
export function computeCatalogFingerprint(response) {
  if (!response || typeof response !== 'object') return '';
  const data = response.data;
  const canonicalData = Array.isArray(data)
    ? data.map((item) =>
        item && typeof item === 'object' && ('currentPrice' in item || 'sku' in item || 'title' in item)
          ? canonicalProductSlice(item)
          : item,
      )
    : data && typeof data === 'object' && ('currentPrice' in data || 'sku' in data || 'title' in data)
      ? canonicalProductSlice(data)
      : data ?? null;

  const meta = response.meta
    ? {
        total: response.meta.total ?? null,
        current_page: response.meta.current_page ?? null,
        last_page: response.meta.last_page ?? null,
        per_page: response.meta.per_page ?? null,
      }
    : null;

  try {
    return JSON.stringify({ d: canonicalData, m: meta });
  } catch {
    return '';
  }
}

export function readPersistedCatalog(path) {
  if (!isCatalogResource(path)) return null;
  const envelope = readEnvelope();
  const entry = envelope.entries[path];
  if (!entry || !entry.response) return null;
  if (Date.now() - (entry.updatedAt || 0) > getPersistTtlMs()) {
    delete envelope.entries[path];
    writeEnvelope(envelope);
    return null;
  }
  return entry;
}

export function writePersistedCatalog(path, response, version = null) {
  if (!isCatalogResource(path) || !response) return;
  const resolvedVersion = version || response.catalog_version || null;
  const envelope = readEnvelope();
  envelope.entries[path] = {
    response,
    version: resolvedVersion,
    fingerprint: computeCatalogFingerprint(response),
    updatedAt: Date.now(),
  };
  if (resolvedVersion) {
    envelope.version = resolvedVersion;
  }
  writeEnvelope(envelope);
}

export function clearPersistedCatalog(path = null) {
  const storage = getStorage();
  if (!storage) return;
  if (!path) {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return;
  }
  const envelope = readEnvelope();
  if (path in envelope.entries) {
    delete envelope.entries[path];
    writeEnvelope(envelope);
  }
}

export function readPersistedCatalogVersion() {
  return readEnvelope().version;
}

/**
 * Find a matching product object inside any cached product list entry
 * so ProductDetail can paint title, price and primary image immediately
 * while the full detail payload loads.
 */
export function findProductInCachedLists(id, type, memoryEntries = null) {
  if (!id) return null;
  const key = String(id);
  const expectedType = type === 'accessories' ? 'accessories' : 'products';

  const scanResponse = (response) => {
    const list = Array.isArray(response?.data) ? response.data : null;
    if (!list) return null;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const matchesId = String(item.id) === key || String(item.slug || '') === key;
      if (!matchesId) continue;
      const itemType = item.collectionType === 'accessories' ? 'accessories' : 'products';
      if (!type || itemType === expectedType || String(item.id) === key) {
        return item;
      }
    }
    return null;
  };

  if (memoryEntries) {
    for (const [path, entry] of memoryEntries.entries()) {
      if (!path.startsWith('/products?')) continue;
      const match = scanResponse(entry?.response);
      if (match) return match;
    }
  }

  const envelope = readEnvelope();
  const ttl = getPersistTtlMs();
  const now = Date.now();
  for (const [path, entry] of Object.entries(envelope.entries)) {
    if (!path.startsWith('/products?')) continue;
    if (now - (entry?.updatedAt || 0) > ttl) continue;
    const match = scanResponse(entry?.response);
    if (match) return match;
  }

  return null;
}
