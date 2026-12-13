import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTDOWN_OPTIONS,
  PHOTOBOOTH_FILTERS,
  canvasToEditorCoords,
  computeImageFitRect,
  editorToCanvasCoords,
  getRequiredPhotoCount,
  normalizeLayoutConfig,
} from '../src/photobooth/composer.js';
import { mapCameraError } from '../src/photobooth/camera.js';

test('cover fit crops without distorting aspect ratio for landscape and portrait sources', () => {
  // Wide 16:9 webcam image into 4:3 slot -> crops width symmetrically, keeps full height
  const wide = computeImageFitRect(1920, 1080, 1000, 750, 'cover');
  assert.equal(wide.sy, 0);
  assert.equal(wide.sh, 1080);
  assert.equal(Math.round(wide.sw), 1440);
  assert.equal(Math.round(wide.sx), 240);
  assert.equal(wide.dw, 1000);
  assert.equal(wide.dh, 750);

  // Tall portrait image into 4:3 landscape slot -> crops height symmetrically
  const tall = computeImageFitRect(900, 1600, 1000, 750, 'cover');
  assert.equal(tall.sx, 0);
  assert.equal(tall.sw, 900);
  assert.equal(Math.round(tall.sh), 675);
  assert.equal(Math.round(tall.sy), Math.round((1600 - 675) / 2));
});

test('contain fit letterboxes cleanly inside target slot', () => {
  const fit = computeImageFitRect(1600, 800, 1000, 1000, 'contain');
  assert.equal(fit.dw, 1000);
  assert.equal(fit.dh, 500);
  assert.equal(fit.dx, 0);
  assert.equal(fit.dy, 250);
});

test('editor and original canvas coordinate conversion stays accurate across scales', () => {
  const scale = 0.25;
  assert.equal(canvasToEditorCoords(1200, scale), 300);
  assert.equal(editorToCanvasCoords(300, scale), 1200);
  assert.equal(editorToCanvasCoords(canvasToEditorCoords(950, 0.37), 0.37), 950);
});

test('layout normalization derives required photo count dynamically from slot captureIndex', () => {
  const layout = normalizeLayoutConfig({
    canvas: { width: 1200, height: 3600 },
    slots: [
      { id: 1, captureIndex: 0, x: 100, y: 100, width: 1000, height: 750, rotation: 0, fit: 'cover' },
      { id: 2, captureIndex: 1, x: 100, y: 950, width: 1000, height: 750, rotation: 3, fit: 'cover' },
      { id: 3, captureIndex: 2, x: 100, y: 1800, width: 1000, height: 750, rotation: 0, fit: 'cover' },
    ],
  });
  assert.equal(layout.photoCount, 3);
  assert.equal(getRequiredPhotoCount({ layout_config: layout }), 3);
});

test('all 8 color filters and the immediate, 3s, 5s, and 10s timer options are configured', () => {
  const ids = PHOTOBOOTH_FILTERS.map((f) => f.id);
  assert.deepEqual(ids, ['original', 'bw', 'vintage', 'warm', 'cool', 'sepia', 'film', 'soft-pink']);
  assert.deepEqual(COUNTDOWN_OPTIONS, [0, 3, 5, 10]);
});

test('camera error mapper returns explicit diagnostics for permission, missing device, busy camera, and HTTPS', () => {
  assert.equal(mapCameraError({ name: 'NotAllowedError' }).code, 'permission-denied');
  assert.equal(mapCameraError({ name: 'NotFoundError' }).code, 'no-camera');
  assert.equal(mapCameraError({ name: 'NotReadableError' }).code, 'camera-in-use');
  assert.equal(mapCameraError({ name: 'OverconstrainedError' }).code, 'unsupported-resolution');
  assert.equal(mapCameraError({ name: 'SecurityError' }).code, 'insecure-context');
});
