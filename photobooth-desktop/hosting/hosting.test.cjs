const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { setTimeout: pause } = require('node:timers/promises');
const sharp = require('sharp');

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

function decryptState(encrypted, secret, workspace) {
  const cipher = createDecipheriv('aes-256-gcm', secret, encrypted.subarray(0, 12));
  cipher.setAAD(Buffer.from(workspace));
  cipher.setAuthTag(encrypted.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(encrypted.subarray(28)), cipher.final()]));
}

function encryptState(state, secret, workspace) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret, iv);
  cipher.setAAD(Buffer.from(workspace));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(state)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

for (const sepay of [false, true]) test('hosted account activation, isolated machines and '+(sepay ? 'SePay' : 'manual payment'), { timeout: 30000 }, async (t) => {
  const a = 'a'.repeat(24);
  const b = 'b'.repeat(24);
  const key = (workspace) => 'MFC-' + workspace.repeat(2);
  const bridgeSecret = 'only-a-test-booth-bridge-credential';
  const payments = new Map();
  let uploadedPrint;
  let cloudUploads = 0;
  const backend = http.createServer(async (request, response) => {
    if (request.url === '/api/v1/desktop/photos' && request.method === 'POST') {
      assert.equal(request.headers.authorization, 'Bearer ' + key(a));
      assert.equal(request.headers['x-myfcam-device'], 'booth-' + a);
      const multipart = await new Request('http://127.0.0.1' + request.url, {
        method: 'POST', headers: request.headers, body: request, duplex: 'half',
      }).formData();
      assert.match(multipart.get('upload_id'), /^[a-f0-9-]{36}$/);
      const input = Buffer.from(await multipart.get('photo').arrayBuffer());
      assert.equal((await sharp(input).metadata()).format, 'png');
      uploadedPrint = await sharp(input).webp({ lossless: true }).toBuffer();
      cloudUploads += 1;
      response.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: { id: 7 } }));
      return;
    }
    if (request.url.startsWith('/api/v1/desktop/photos/7/download?format=')) {
      assert.equal(request.headers.authorization, 'Bearer ' + key(a));
      const format = new URL(request.url, 'http://localhost').searchParams.get('format');
      const url = 'http://127.0.0.1:' + backend.address().port + '/private-export?format=' + format;
      return response.end(JSON.stringify({ data: { url } }));
    }
    if (request.url.startsWith('/private-export?format=')) {
      const format = new URL(request.url, 'http://localhost').searchParams.get('format');
      const image = sharp(uploadedPrint);
      const result = await (format === 'jpeg' ? image.jpeg({ quality: 95 }) : image.png()).toBuffer();
      return response.writeHead(200, { 'Content-Type': 'image/' + format }).end(result);
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    const data = JSON.parse(body);
    if (request.url.endsWith('/sepay/internal/booth')) {
      assert.equal(request.headers.authorization, 'Bearer '+bridgeSecret);
      assert.equal(data.license_key, key(data.workspace));
      const id = data.workspace + data.order;
      if (data.operation === 'create' && !payments.has(id)) {
        payments.set(id, {
          expires_at: new Date(Date.now()+300000).toISOString(), state: 'waiting',
          account: '00001111', name: 'MB', holder: 'TEST', amount: data.amount, reference: 'MFC123456789012',
          qr_url: 'https://example.test/qr.png',
        });
      }
      const payment = payments.get(id);
      if (!payment) response.statusCode = 404;
      response.end(JSON.stringify({ data: payment }));
      return;
    }
    const valid = request.url.endsWith('/desktop-pin/verify') ? data.pin === '0427'
      : data.workspace && data.key === key(data.workspace);
    response.end(JSON.stringify({ data: { valid: Boolean(valid), expires_at: null } }));
  });
  const backendPort = await listen(backend);
  t.after(() => backend.close());
  const reservation = http.createServer();
  const port = await listen(reservation);
  await new Promise((resolve) => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'myfcam-booth-hosting-'));
  fs.copyFileSync(path.join(__dirname, 'app.cjs'), path.join(root, 'app.cjs'));
  fs.cpSync(path.join(__dirname, '..', 'preview'), path.join(root, 'preview'), { recursive: true });
  const build = process.env.MYFCAM_HOSTING_TEST_BUILD || path.join(__dirname, '..', 'dist');
  fs.cpSync(build, path.join(root, 'public'), { recursive: true });
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({
    publicOrigin: origin, backendOrigin: 'http://127.0.0.1:' + backendPort, basePath: '/__booth',
  }));
  let child = null;
  const environment = { ...process.env, PORT: String(port), NODE_PATH: process.env.NODE_PATH || path.join(__dirname, 'node_modules'),
    SEPAY_ENABLED: String(sepay), SEPAY_BOOTH_BRIDGE_SECRET: bridgeSecret };
  t.after(async () => {
    if (child && child.exitCode === null) {
      const closed = once(child, 'close');
      child.kill();
      await closed;
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  async function start() {
    child = spawn(process.execPath, [path.join(root, 'app.cjs')], {
      env: environment,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const response = await fetch(origin + '/__booth/up').catch(() => null);
      if (response?.ok) return;
      if (child.exitCode !== null) break;
      await pause(50);
    }
    assert.fail('Hosted service did not start.');
  }
  async function post(action, body, headers = {}, expected = 200) {
    const response = await fetch(origin + '/__booth/action/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, expected, JSON.stringify(data));
    return data;
  }

  await start();
  assert.equal((await fetch(origin + '/__booth/employee?workspace=' + a)).status, 404);
  const ui = await fetch(origin + '/__booth/admins?section=machines&workspace=' + a);
  assert.equal(ui.status, 200);
  assert.match(await ui.text(), /MYFCam Photo Booth/);
  assert.equal((await fetch(origin + '/__booth/booth-photos/' + 'f'.repeat(48))).status, 200);
  const context = (workspace) => ({ 'X-Booth-Workspace': workspace });
  await post('activate', { key: key(b) }, context(a), 403);
  assert.deepEqual(await post('bootstrap', {}, context(a)), { activated: false });
  await post('activate', { key: key(a) }, context(a));
  await post('activate', { key: key(b) }, context(b));
  const shift = await post('login', { role: 'admin', pin: '0427' }, context(a));
  const admin = { ...context(a), 'X-Booth-Shift': shift.key };
  await post('login', { role: 'employee', employeeId: 'retired-worker', pin: '0427' }, context(a), 403);
  for (const action of ['roster', 'employee', 'employee-pin', 'delete-employee']) {
    await post(action, { id: 'retired-worker' }, admin, 404);
  }
  const operations = await post('operations', {}, admin);
  await post('operations', {}, { ...context(b), 'X-Booth-Shift': shift.key }, 401);
  const machine = operations.machines[0];
  const { accessToken } = await post('issue-machine-access', { id: machine.id }, admin);
  await post('authorize-machine', { accessToken }, context(b), 403);
  assert.equal((await post('authorize-machine', { accessToken })).machineName, machine.name);
  const paired = await post('pair', { accessToken, code: machine.pairCode });
  await post('pair', { accessToken, code: machine.pairCode }, {}, 403);
  const device = { 'X-Booth-Device': paired.key };
  assert.equal((await post('machine-state', {}, device)).machine.id, machine.id);
  const order = await post('checkout', { packageId: operations.packages[0].id }, device);
  const orderStatus = await post('order-status', { id: order.id }, device);
  const paymentToken = new URL(orderStatus.payUrl).pathname.split('/').at(-1);
  await post('simulate-payment', { paymentToken, amount: order.amount }, {}, 404);
  if (sepay) {
    assert.equal((await post('checkout', { packageId: operations.packages[0].id }, device)).id, order.id);
    assert.equal(payments.size, 1);
    assert.equal(orderStatus.payment.reference, 'MFC123456789012');
    assert.equal(orderStatus.bank.account, '00001111');
    assert.equal((await post('payment-view', { paymentToken })).status, 'waiting');
    await post('confirm-payment', { id: order.id }, admin, 409);
    payments.get(a + order.id).state = 'paid';
    assert.equal((await post('order-status', { id: order.id }, device)).status, 'authorized');
    assert.equal((await post('order-status', { id: order.id }, device)).status, 'authorized');
  } else {
    assert.equal((await post('confirm-payment', { id: order.id }, admin)).status, 'authorized');
  }
  const workspaceLock = path.join(root, 'data', a + '.lock');
  for (let attempt = 0; attempt < 30 && fs.existsSync(workspaceLock); attempt += 1) await pause(50);
  assert.equal(fs.existsSync(workspaceLock), false);
  const closed = once(child, 'close');
  child.kill();
  await closed;

  const secret = fs.readFileSync(path.join(root, 'data', 'secret'));
  const directory = path.join(root, 'data', a);
  const file = path.join(directory, 'state');
  const legacy = decryptState(fs.readFileSync(file), secret, a);
  legacy.state.employees = [{ id: 'retired-worker', active: true }];
  legacy.shifts.push(['old-employee-key', { role: 'employee', employeeId: 'retired-worker', expiresAt: Date.now() + 60000 }]);
  const before = encryptState(legacy, secret, a);
  fs.writeFileSync(file, before);
  if (sepay) {
    const migrate = spawnSync(process.execPath, [path.join(root, 'app.cjs'), '--retire-employee-access'], { env: environment, encoding: 'utf8' });
    assert.equal(migrate.status, 0, migrate.stderr);
    assert.equal(JSON.parse(migrate.stdout).migratedWorkspaces, 1);
  }
  await start();
  const retired = { ...context(a), 'X-Booth-Shift': 'old-employee-key' };
  assert.deepEqual(await post('bootstrap', {}, retired), { activated: true });
  await post('operations', {}, retired, 401);
  await post('listSavedPhotos', {}, retired, 401);
  await post('confirm-payment', { id: order.id }, retired, 401);
  assert.equal((await fetch(origin + '/__booth/admin-media/' + order.id + '?format=png', { headers: retired })).status, 401);
  const cleaned = decryptState(fs.readFileSync(file), secret, a);
  assert.equal(Object.hasOwn(cleaned.state, 'employees'), false);
  assert.deepEqual(cleaned.state.orders, legacy.state.orders);
  assert.equal(cleaned.shifts.some(([id]) => id === 'old-employee-key'), false);
  const backups = fs.readdirSync(directory).filter((name) => name.startsWith('state.before-employee-removal-'));
  assert.equal(backups.length, 1);
  assert.deepEqual(fs.readFileSync(path.join(directory, backups[0])), before);
  assert.equal((await post('machine-state', {}, device)).machine.id, machine.id);
  assert.equal((await post('operations', {}, admin)).orders[0].status, 'authorized');
  const session = (await post('machine-state', {}, device)).order;
  const source = await sharp({ create: { width: 600, height: 1800, channels: 3, background: '#27554a' } }).png().toBuffer();
  const photo = 'data:image/png;base64,' + source.toString('base64');
  await post('choose-frame', { id: order.id, frameKey: session.pack.allowedFrames[0].frameKey }, device);
  for (let index = 0; index < session.pack.captureCount; index += 1) {
    const shot = await post('record-shot', { id: order.id, index, dataUrl: photo }, device);
    if (index === 0) {
      assert.equal(shot.canRetake, true);
      await post('record-shot', { id: order.id, index, dataUrl: photo, retake: true }, device);
    }
  }
  assert.equal((await post('finish', { id: order.id, dataUrl: photo }, device)).status, 'finished');
  await post('finish', { id: order.id, dataUrl: photo }, device);
  assert.equal(cloudUploads, 1);
  assert.equal(uploadedPrint.subarray(12, 16).toString(), 'VP8L');
  for (const format of ['png', 'jpeg']) {
    const result = await fetch(origin + '/__booth/admin-media/' + order.id + '?format=' + format, { headers: admin });
    assert.equal(result.headers.get('Content-Type'), 'image/' + format);
    const meta = await sharp(Buffer.from(await result.arrayBuffer())).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [600, 1800, format]);
  }
  assert.equal((await fetch(origin + '/data/secret')).status, 404);
  assert.equal((await fetch(origin + '/data/' + a + '/state')).status, 404);
});
