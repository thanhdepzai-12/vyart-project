const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { createPreviewApi } = require('../preview/server.cjs');
const { fixtureState } = require('../preview/fixtures.cjs');
const sharp = require('sharp');

const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCrsAAAAASUVORK5CYII=';

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
}

test('preview charges the selected plan, resumes shots, gates photos and invalidates QR on print confirmation', async (t) => {
  const tempRoot = path.resolve(tmpdir());
  const directory = mkdtempSync(path.join(tempRoot, 'myfcam-booth-test-'));
  t.after(() => {
    if (path.dirname(path.resolve(directory)) === tempRoot && path.basename(directory).startsWith('myfcam-booth-test-')) {
      rmSync(directory, { recursive: true, force: true });
    }
  });
  const licenseServer = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => { raw += chunk.toString(); });
    request.on('end', () => {
      const input = JSON.parse(raw);
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ data: { valid: !request.url.includes('desktop-pin') || input.pin === '0123' } }));
    });
  });
  const backendOrigin = await listen(licenseServer);
  t.after(() => licenseServer.close());
  let handle;
  const server = createServer((request, response) => handle(request, response, () => {
    response.statusCode = 404;
    response.end();
  }));
  const origin = await listen(server);
  t.after(() => server.close());
  const stateFile = path.join(directory, 'state.json');
  const initialState = fixtureState();
  initialState.employees = [{ id: 'legacy', name: 'Ca cũ', phone: '0900000001', active: false, salt: 'test-salt', pinHash: 'test-hash' }];
  writeFileSync(stateFile, JSON.stringify(initialState));
  handle = createPreviewApi({ directory, backendOrigin, publicOrigin: origin });
  const backup = readdirSync(directory).find((file) => file.startsWith('state.json.before-employee-removal-'));
  assert.ok(backup);
  assert.deepEqual(JSON.parse(readFileSync(path.join(directory, backup), 'utf8')), initialState);
  assert.equal(Object.hasOwn(JSON.parse(readFileSync(stateFile, 'utf8')), 'employees'), false);
  const action = async (name, data = {}, options = {}) => {
    const result = await fetch(origin + '/__booth/action/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      body: JSON.stringify(data),
    });
    assert.equal(result.status, options.status || 200, name);
    return result.json();
  };

  await action('activate', { key: 'MFC-' + 'a'.repeat(48) });
  await action('login', { role: 'admin', pin: '1111' }, { status: 403 });
  const admin = { 'X-Booth-Shift': (await action('login', { role: 'admin', pin: '0123' })).key };
  const legacySession = { 'X-Booth-Shift': 'retired-session' };
  await action('login', { role: 'employee', employeeId: 'legacy', pin: '0621' }, { status: 403 });
  await action('roster', {}, { status: 401 });
  await action('roster', {}, { headers: admin, status: 404 });
  await action('employee-pin', { id: 'legacy' }, { headers: admin, status: 404 });
  await action('employee', {}, { headers: admin, status: 404 });
  const operations = await action('operations', {}, { headers: admin });
  assert.equal(Object.hasOwn(operations, 'employees'), false);
  await action('bank', { bank: 'Demo', account: '1234567890', holder: 'MYFCAM' }, { headers: legacySession, status: 401 });
  const [machine] = operations.machines;
  await action('checkout', { packageId: 'classic' }, { status: 401 });
  await action('issue-machine-access', { id: machine.id }, { headers: legacySession, status: 401 });
  await action('pair', { code: machine.pairCode }, { status: 422 });
  const former = await action('issue-machine-access', { id: machine.id }, { headers: admin });
  const { accessToken } = await action('issue-machine-access', { id: machine.id }, { headers: admin });
  assert.notEqual(accessToken, former.accessToken);
  await action('authorize-machine', former, { status: 403 });
  assert.equal((await action('authorize-machine', { accessToken })).machineName, machine.name);
  await action('machine', { name: 'Buồng khác' }, { headers: admin });
  const another = (await action('operations', {}, { headers: admin })).machines.find((item) => item.id !== machine.id);
  await action('pair', { code: another.pairCode, accessToken }, { status: 403 });
  const pair = { code: machine.pairCode, accessToken };
  const device = { 'X-Booth-Device': (await action('pair', pair)).key };
  await action('pair', pair, { status: 403 });
  await action('issue-machine-access', { id: machine.id }, { headers: admin, status: 409 });
  assert.ok((await action('machine-state', {}, { headers: device })).config.branding);
  const abandoned = await action('checkout', { packageId: 'classic', extraPrints: 0 }, { headers: device });
  await action('cancel', { id: abandoned.id }, { headers: device });
  const order = await action('checkout', { packageId: 'newspaper', extraPrints: 1, price: 1 }, { headers: device });
  assert.equal(order.amount, 80000);
  assert.equal(order.pack.captureCount, 6);
  assert.equal(order.printCount, 2);
  await action('choose-frame', { id: order.id, frameKey: 'news' }, { headers: device, status: 409 });
  const qr = await action('order-status', { id: order.id }, { headers: device });
  const paymentToken = qr.payUrl.split('/').at(-1);
  const partial = await action('simulate-payment', { paymentToken, amount: 50000 });
  assert.equal(partial.status, 'short');
  await action('simulate-payment', { paymentToken, amount: 30000 }, { status: 409 });
  const paid = await action('cash-remainder', { id: order.id }, { headers: admin });
  assert.equal(paid.status, 'authorized');
  assert.equal(paid.received, 80000);
  await action('cash-remainder', { id: order.id }, { headers: admin, status: 409 });
  await action('choose-frame', { id: order.id, frameKey: 'news' }, { headers: device });
  await action('record-shot', { id: order.id, index: 1, dataUrl: samplePng }, { headers: device, status: 409 });
  for (let index = 0; index < 6; index += 1) {
    await action('record-shot', { id: order.id, index, dataUrl: samplePng }, { headers: device });
  }
  const state = await action('machine-state', {}, { headers: device });
  assert.equal(state.order.status, 'review');
  assert.equal(state.order.photos.length, 6);
  const raw = await action('share-order', { id: order.id }, { headers: admin });
  const shareId = raw.shareUrl.split('/').at(-1);
  const shareData = origin + '/__booth/share-data/' + shareId;
  assert.equal((await (await fetch(shareData)).json()).length, 6);
  const printFile = await sharp({ create: { width: 600, height: 1800, channels: 3, background: '#1e654b' } }).png().toBuffer();
  const printData = 'data:image/png;base64,' + printFile.toString('base64');
  const merged = await action('share', { id: order.id, dataUrl: printData }, { headers: device });
  assert.equal(merged.shareUrl, raw.shareUrl);
  const mergedUrls = await (await fetch(shareData)).json();
  assert.equal(mergedUrls.length, 1);
  const guestImage = await fetch(origin + mergedUrls[0] + '?format=png');
  assert.equal(guestImage.headers.get('Content-Type'), 'image/png');
  assert.equal((await sharp(Buffer.from(await guestImage.arrayBuffer())).metadata()).height, 1800);
  await action('finish', { id: order.id, dataUrl: printData }, { headers: device });
  assert.equal((await fetch(shareData)).status, 410);
  assert.equal((await action('machine-state', {}, { headers: device })).order, null);
  const gallery = await action('listSavedPhotos', { page: 1 }, { headers: admin });
  const saved = gallery.photos[0];
  const master = readFileSync(path.join(directory, 'media', saved.filename));
  assert.equal(master.subarray(12, 16).toString(), 'VP8L');
  for (const format of ['png', 'jpeg']) {
    const url = origin + saved.url + '?format=' + format;
    assert.equal((await fetch(url)).status, 401);
    const exported = await fetch(url, { headers: admin });
    assert.equal(exported.headers.get('Content-Type'), 'image/' + format);
    const metadata = await sharp(Buffer.from(await exported.arrayBuffer())).metadata();
    assert.deepEqual([metadata.width, metadata.height, metadata.format], [600, 1800, format]);
  }
  const cash = await action('cash-open', { machineId: state.machine.id, packageId: 'classic' }, { headers: admin });
  assert.equal(cash.status, 'authorized');
  await action('choose-frame', { id: cash.id, frameKey: 'news' }, { headers: device, status: 404 });
  await action('operations', {}, { headers: legacySession, status: 401 });
});
