const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { createCloudPhotos, isLocalPhotoDownload } = require('../electron/cloudPhotos.cjs');

test('only signed test-photo links on the configured loopback origin are local downloads', () => {
  const apiBaseUrl = 'http://localhost:8000/api/v1';
  const path = '/storage/desktop/photo-tests/1/photo.png?signature=example';
  assert.equal(isLocalPhotoDownload(new URL('http://localhost:8000' + path), apiBaseUrl), true);
  assert.equal(isLocalPhotoDownload(new URL('http://localhost:9000' + path), apiBaseUrl), false);
  assert.equal(isLocalPhotoDownload(new URL('https://example.test' + path), apiBaseUrl), false);
  assert.equal(isLocalPhotoDownload(new URL('http://localhost:8000/storage/private.png?signature=example'), apiBaseUrl), false);
});

test('desktop sends only its composed photo and keeps the same upload ID on retry', async (t) => {
  const requests = [];
  const key = `MFC-${'a'.repeat(48)}`;
  const server = http.createServer(async (req, res) => {
    const current = { url: req.url, method: req.method, key: req.headers.authorization, device: req.headers['x-myfcam-device'] };
    requests.push(current);
    if (req.method === 'POST') {
      const form = await new Request('http://127.0.0.1'+req.url, { method: 'POST', headers: req.headers, body: req, duplex: 'half' }).formData();
      current.fields = [...form.keys()];
      current.uploadId = form.get('upload_id');
      current.photo = new Uint8Array(await form.get('photo').arrayBuffer());
    }
    if (req.method === 'DELETE') {
      res.writeHead(204).end();
      return;
    }
    const photo = { id: 4, url: 'https://example.r2.cloudflarestorage.com/private.png', date: '2026-11-30' };
    const payload = req.url.includes('page=') ? { data: [photo], meta: { last_page: 1 } } : { data: photo };
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ success: true, ...payload }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const store = {
    getDecryptedLicenseKey: () => key,
    getPublicLicense: () => ({ valid: true }),
    getLicenseRaw: () => ({ deviceId: 'win-activated' }),
    getConfig: () => ({ apiBaseUrl: `http://127.0.0.1:${server.address().port}/api/v1` }),
  };
  const client = createCloudPhotos(store);
  const uploadId = '7fb68088-0e89-4cb6-8797-981c2360f7d5';
  const dataUrl = 'data:image/png;base64,AQID';
  assert.equal((await client.save(dataUrl, uploadId)).id, 4);
  assert.equal((await client.save(dataUrl, uploadId)).id, 4);
  assert.equal((await client.list('2026-11-30', 1)).data.length, 1);
  assert.match(await client.download(4), /^https:/);
  await client.delete(4);
  assert.deepEqual(requests.map((entry) => entry.url), [
    '/api/v1/desktop/photos', '/api/v1/desktop/photos', '/api/v1/desktop/photos?page=1&date=2026-11-30',
    '/api/v1/desktop/photos/4/download?format=png', '/api/v1/desktop/photos/4',
  ]);
  for (const request of requests) {
    assert.equal(request.key, `Bearer ${key}`);
    assert.equal(request.device, 'win-activated');
  }
  for (const request of requests.slice(0, 2)) {
    assert.deepEqual(request.fields, ['upload_id', 'photo']);
    assert.equal(request.uploadId, uploadId);
    assert.deepEqual(request.photo, Uint8Array.of(1, 2, 3));
  }

  const unsafeServer = createCloudPhotos({ ...store, getConfig: () => ({ apiBaseUrl: 'http://192.0.2.10/api/v1' }) });
  await assert.rejects(unsafeServer.list('', 1), /HTTPS/);
});
