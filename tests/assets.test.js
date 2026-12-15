import test from 'node:test';
import assert from 'node:assert/strict';
import { R2_PUBLIC_BASE, productImageSrc, productImageSrcSet, r2AssetUrl } from '../src/utils/assets.js';

test('catalog and optimized image paths resolve to Cloudflare R2 public URLs', () => {
  assert.equal(
    productImageSrc('/Images/catalog/cameras/may-anh-canon-eos-r50.webp'),
    `${R2_PUBLIC_BASE}/catalog/cameras/may-anh-canon-eos-r50.webp`,
  );
  assert.equal(
    productImageSrc('Images/optimized/hero-rock-stage.webp'),
    `${R2_PUBLIC_BASE}/optimized/hero-rock-stage.webp`,
  );
  assert.equal(
    r2AssetUrl('/optimized/brands.webp'),
    `${R2_PUBLIC_BASE}/optimized/brands.webp`,
  );
  assert.equal(
    productImageSrcSet(undefined),
    `${R2_PUBLIC_BASE}/optimized/main-camera.webp`,
  );
});

test('legacy local image paths and remote URLs remain usable', () => {
  for (const path of [
    'Images/lens.png',
    './Images/lens.png',
    '../Images/lens.png',
    '/public/Images/lens.png',
    'Images\\lens.png',
  ]) {
    assert.equal(productImageSrc(path), '/Images/lens.png');
  }
  assert.equal(productImageSrc(undefined), '/Images/MainCamera.png');
  assert.equal(
    productImageSrc(' https://example.test/new-image.png '),
    'https://example.test/new-image.png',
  );
  assert.equal(productImageSrc('blob:upload-preview'), 'blob:upload-preview');
});
