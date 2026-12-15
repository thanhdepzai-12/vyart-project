export const R2_PUBLIC_BASE = 'https://pub-bbc686a97fb3421ea9722bcc4cdc06d9.r2.dev';

export function r2AssetUrl(key) {
  const clean = String(key ?? '').replace(/^\/+/, '');
  return `${R2_PUBLIC_BASE}/${clean}`;
}

// Resolve product and catalog images, routing migrated catalog/optimized assets to Cloudflare R2.
export function productImageSrc(value) {
  const src = typeof value === 'string' ? value.trim() : '';
  if (!src) return '/Images/MainCamera.png';
  const local = src.replace(/\\/g, '/').replace(/^(?:\.{1,2}\/)+/, '');
  if (/^\/?(?:public\/)?Images\/(catalog|optimized)\//i.test(local)) {
    return r2AssetUrl(local.replace(/^\/?(?:public\/)?Images\//i, ''));
  }
  if (/^\/?(?:public\/)?Images\//i.test(local)) {
    return local.replace(/^\/?(?:public\/)?Images\//i, '/Images/');
  }
  return src;
}

export function productImageSrcSet(value) {
  const source = productImageSrc(value);
  if (source === '/Images/MainCamera.png') return r2AssetUrl('optimized/main-camera.webp');
  return undefined;
}
