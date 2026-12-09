const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { setTimeout: pause } = require('node:timers/promises');

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

for (const sepay of [false, true]) test('hosted account activation, isolated machines and '+(sepay ? 'SePay' : 'manual payment'), { timeout: 30000 }, async (t) => {
  const a = 'a'.repeat(24);
  const b = 'b'.repeat(24);
  const key = (workspace) => 'MFC-' + workspace.repeat(2);
  const bridgeSecret = 'only-a-test-booth-bridge-credential';
  const payments = new Map();
  const backend = http.createServer(async (request, response) => {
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
  fs.cpSync(path.join(__dirname, '..', 'dist'), path.join(root, 'public'), { recursive: true });
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({
    publicOrigin: origin, backendOrigin: 'http://127.0.0.1:' + backendPort, basePath: '/__booth',
  }));
  let child = null;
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
      env: { ...process.env, PORT: String(port), NODE_PATH: process.env.NODE_PATH || path.join(__dirname, 'node_modules'),
        SEPAY_ENABLED: String(sepay), SEPAY_BOOTH_BRIDGE_SECRET: bridgeSecret },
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
  const closed = once(child, 'close');
  child.kill();
  await closed;
  await start();
  assert.equal((await post('machine-state', {}, device)).machine.id, machine.id);
  assert.equal((await post('operations', {}, admin)).orders[0].status, 'authorized');
  assert.equal((await fetch(origin + '/data/secret')).status, 404);
  assert.equal((await fetch(origin + '/data/' + a + '/state')).status, 404);
});
