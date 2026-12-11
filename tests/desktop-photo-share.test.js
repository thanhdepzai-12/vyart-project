import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const script = await readFile(new URL('../backend/public/photobooth-share.js', import.meta.url), 'utf8');

function viewer(t, canShare) {
  const dom = new JSDOM(
    '<main data-photo-share data-image-url="/image" data-filename="photo.png"><img id="guest-photo" hidden><a id="save-photo" href="/download" download="photo.png">Lưu ảnh</a><p id="photo-status"></p></main>',
    { runScripts: 'outside-only', url: 'https://booth.example.test/' },
  );
  t.after(() => dom.window.close());
  const { window } = dom;
  let shared;
  window.fetch = async () => ({
    ok: true,
    headers: { get: () => 'image/png' },
    blob: async () => new window.Blob(['test image'], { type: 'image/png' }),
  });
  window.URL.createObjectURL = () => 'blob:test-preview';
  window.URL.revokeObjectURL = () => {};
  window.navigator.canShare = ({ files }) => canShare && files.length === 1;
  window.navigator.share = (event) => {
    shared = event;
    return Promise.resolve();
  };
  window.eval(script);
  const button = window.document.getElementById('save-photo');
  const photo = window.document.getElementById('guest-photo');
  return {
    button, photo, getShared: () => shared,
    click: () => {
      const event = new window.MouseEvent('click', { bubbles: true, cancelable: true });
      button.dispatchEvent(event);
      return event.defaultPrevented;
    },
  };
}

test('save opens the share sheet with the preloaded image file', async (t) => {
  const page = viewer(t, true);
  assert.equal(page.click(), true);
  assert.equal(page.getShared(), undefined);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(page.photo.hidden, false);
  assert.equal(page.click(), true);
  assert.equal(page.getShared().files[0].name, 'photo.png');
  assert.equal(page.getShared().files[0].type, 'image/png');
});

test('save uses the signed download link when file sharing is unavailable', async (t) => {
  const page = viewer(t, false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(page.click(), false);
  assert.equal(page.button.getAttribute('href'), '/download');
  assert.equal(page.getShared(), undefined);
});
