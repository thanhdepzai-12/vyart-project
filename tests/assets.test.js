import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import cachedImages from '../src/data/product-images.json' with { type: 'json' };
import { productImageSrc } from '../src/utils/assets.js';

test('existing product image URLs use complete local image files', () => {
  assert.ok(Object.keys(cachedImages).length > 0, 'The product image cache must not be empty.');
  for (const [remote, local] of Object.entries(cachedImages)) {
    assert.match(remote, /^https:\/\//);
    assert.match(local, /^\/Images\/products\/[a-f0-9]+\.(png|jpg|webp|gif|avif)$/);
    assert.equal(productImageSrc(remote), local);
    assert.ok(statSync(new URL(`../public${local}`, import.meta.url)).size > 100);
  }
});
test('legacy image paths work on SPA routes and new upload URLs remain usable', () => {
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
