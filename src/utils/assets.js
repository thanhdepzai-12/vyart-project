import cachedImages from '../data/product-images.json' with { type: 'json' };
import variants from '../data/product-image-variants.json' with { type: 'json' };

// Render bundled product images when a cached copy is available.
export function productImageSrc(value) {
  const src = typeof value === 'string' ? value.trim() : '';
  if (!src) return '/Images/MainCamera.png';
  if (cachedImages[src]) return cachedImages[src];
  const local = src.replace(/\\/g, '/').replace(/^(?:\.{1,2}\/)+/, '');
  if (/^\/?(?:public\/)?Images\//i.test(local))
    return local.replace(/^\/?(?:public\/)?Images\//i, '/Images/');
  return src;
}

export function productImageSrcSet(value, use = 'card') {
  const source = productImageSrc(value);
  if (source === '/Images/MainCamera.png') return '/Images/optimized/main-camera.webp';
  return variants[source]?.[use];
}
