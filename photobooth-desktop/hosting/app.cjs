const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const { backupEmployeeState, createPreviewApi, readJson, retireEmployeeAccess } = require('./preview/server.cjs');
const config = require('./config.json');

const runtime = createRequire(path.join(__dirname, 'runtime', 'package.json'));
const lockfile = runtime('proper-lockfile');
const qrCode = runtime('qrcode');
const sharp = runtime('sharp');
const publicOrigin = new URL(config.publicOrigin).origin;
const backendOrigin = new URL(config.backendOrigin).origin;
const basePath = (config.basePath || '').replace(/\/+$/, '');
const assets = path.join(__dirname, 'public');
const data = path.join(__dirname, 'data');
fs.mkdirSync(data, { recursive: true, mode: 0o700 });

const secretFile = path.join(data, 'secret');
if (!fs.existsSync(secretFile)) {
  const temporary = secretFile + '.' + crypto.randomBytes(8).toString('hex');
  fs.writeFileSync(temporary, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });
  try { fs.linkSync(temporary, secretFile); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  finally { fs.unlinkSync(temporary); }
}
const secret = fs.readFileSync(secretFile);

function writeState(file, serialized) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secret, iv);
  cipher.setAAD(Buffer.from(path.basename(path.dirname(file))));
  const result = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()]);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file + '.tmp', Buffer.concat([iv, cipher.getAuthTag(), result]), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}

function readState(file) {
  if (!fs.existsSync(file)) return '{}';
  const encrypted = fs.readFileSync(file);
  const cipher = crypto.createDecipheriv('aes-256-gcm', secret, encrypted.subarray(0, 12));
  cipher.setAAD(Buffer.from(path.basename(path.dirname(file))));
  cipher.setAuthTag(encrypted.subarray(12, 28));
  return Buffer.concat([cipher.update(encrypted.subarray(28)), cipher.final()]).toString('utf8');
}

function lockWorkspace(directory) {
  return lockfile.lock(data, {
    lockfilePath: directory + '.lock', retries: { retries: 8, minTimeout: 60, maxTimeout: 300 },
    stale: 30000,
  });
}

function readWorkspace(file) {
  const original = readState(file);
  const saved = JSON.parse(original);
  const shifts = new Map(saved.shifts);
  if (!retireEmployeeAccess(saved.state, shifts)) return { original, saved, shifts };

  if (fs.existsSync(file)) backupEmployeeState(file);
  saved.shifts = [...shifts];
  const sanitized = JSON.stringify(saved);
  writeState(file, sanitized);
  return { original: sanitized, saved, shifts, migrated: true };
}

async function migrateWorkspaces() {
  let count = 0;
  for (const entry of fs.readdirSync(data, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-f0-9]{24}$/.test(entry.name)) continue;
    const directory = path.join(data, entry.name);
    const file = path.join(directory, 'state');
    if (!fs.existsSync(file)) continue;
    const release = await lockWorkspace(directory);
    try {
      if (readWorkspace(file).migrated) count++;
    } finally {
      await release();
    }
  }
  console.log(JSON.stringify({ migratedWorkspaces: count }));
}

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

const tokenRoutes = new Set(['authorize-machine', 'pair', 'payment-view', 'simulate-payment']);
const pairedToken = /^[a-f0-9]{48}$/;

async function boothRequest(request, response, pathname) {
  const [, , route, id] = pathname.split('/');
  const supplied = request.headers['x-booth-workspace'];
  const device = request.headers['x-booth-device'];
  const payload = route === 'action' && tokenRoutes.has(id) ? await readJson(request, 4096) : undefined;
  const token = route === 'share-data' || route === 'share-media' ? id
    : payload?.paymentToken ?? (/^MFC-DEVICE-[a-f0-9]{48}$/.test(payload?.accessToken) ? payload.accessToken.slice(11) : device);
  const frameWorkspace = route === 'frame' ? /^(?:frame|logo)-([a-f0-9]{24})[a-f0-9]{12}\.(?:png|jpeg|webp)$/.exec(id)?.[1] : undefined;
  const workspace = frameWorkspace ?? (pairedToken.test(token) ? token.slice(0, 24) : supplied);
  if (typeof workspace !== 'string' || !/^[a-f0-9]{24}$/.test(workspace)) {
    return json(response, 404, { error: 'Mở trang quản trị từ tài khoản MYFCam để chọn cửa hàng.' });
  }
  if (supplied && supplied !== workspace) return json(response, 403, { error: 'Mã không thuộc cửa hàng này.' });

  const directory = path.join(data, workspace);
  const file = path.join(directory, 'state');
  const activating = route === 'action' && id === 'activate';
  if (!fs.existsSync(file) && !activating) {
    if (route === 'action' && id === 'bootstrap') return json(response, 200, { activated: false });
    return json(response, 404, { error: 'Mã không còn hiệu lực hoặc cửa hàng chưa được kích hoạt.' });
  }
  const release = await lockWorkspace(directory);
  try {
    const { original, saved, shifts } = readWorkspace(file);
    const attempts = new Map(saved.attempts);
    const handle = createPreviewApi({ directory, publicOrigin, backendOrigin, qrCode, sharp, hosted: {
      workspace, shifts, attempts, state: saved.state, pathname,
      sepay: process.env.SEPAY_ENABLED === 'true', sepaySecret: process.env.SEPAY_BOOTH_BRIDGE_SECRET,
      complete(state) {
        if (!state.access) return;
        const updated = JSON.stringify({ state, shifts: [...shifts], attempts: [...attempts] });
        if (updated !== original) writeState(file, updated);
      },
    } });
    await handle(request, response, () => json(response, 404, { error: 'Không tìm thấy.' }), payload);
  } finally {
    await release();
  }
}

const types = {
  '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const pages = /^\/(?:admins|activate-booth|booth|booth-photos\/[a-f0-9]{48}|booth-payment\/[a-f0-9]{48})?\/?$/;
async function serve(request, response) {
  const url = new URL(request.url, publicOrigin);
  const pathname = basePath && (url.pathname === basePath || url.pathname.startsWith(basePath + '/'))
    ? url.pathname.slice(basePath.length) || '/' : url.pathname;
  if (pathname === '/up') return json(response, 200, { service: 'myfcam-photobooth' });
  if (pathname.startsWith('/__booth/')) return boothRequest(request, response, pathname);
  if (basePath && /^\/(?:action|frame|media|admin-media|share-data|share-media)\//.test(pathname)) {
    return boothRequest(request, response, '/__booth' + pathname);
  }
  const page = pages.test(pathname);
  const asset = /^\/assets\/[\w.-]+\.(?:css|js|png|webp|woff2)$/.test(pathname);
  const file = path.join(assets, page ? 'index.html' : pathname);
  if (!['GET', 'HEAD'].includes(request.method) || (!page && !asset) || !fs.existsSync(file)) {
    return json(response, 404, { error: 'Không tìm thấy.' });
  }
  response.writeHead(200, {
    'Content-Type': types[path.extname(file)], 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
    'Cache-Control': page ? 'no-store' : 'public, max-age=31536000, immutable',
  });
  if (request.method === 'HEAD') return response.end();
  fs.createReadStream(file).pipe(response);
}

if (process.argv.includes('--retire-employee-access')) {
  migrateWorkspaces().catch((error) => {
    console.error('Could not retire Photo Booth employee access:', error.message);
    process.exitCode = 1;
  });
} else {
  http.createServer((request, response) => {
    serve(request, response).catch((error) => {
      if (!error.status) console.error('Photo Booth hosting:', error.message);
      if (response.headersSent) return response.destroy();
      json(response, error.status || 503, { error: 'Máy chủ Photo Booth chưa thể xử lý yêu cầu.' });
    });
  }).listen(process.env.PORT || 3000);
}
