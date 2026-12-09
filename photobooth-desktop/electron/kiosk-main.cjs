const { app, BrowserWindow, ipcMain, Menu, safeStorage, session, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const deviceActions = new Set([
  'machine-state', 'checkout', 'order-status', 'cancel', 'choose-frame', 'record-shot', 'share', 'finish',
]);
const localPage = path.join(__dirname, '..', 'dist', 'index.html');
const entry = !app.isPackaged && process.env.VITE_DEV_SERVER_URL
  ? new URL(process.env.VITE_DEV_SERVER_URL).href : pathToFileURL(localPage).href;
let mainWindow;
let savedConnection = null;
let pendingConnection = null;
let connectionFile;

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function serverOrigin(value) {
  let url;
  try { url = new URL(value); }
  catch { fail('Nhập địa chỉ máy chủ, ví dụ http://localhost:5180.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || url.pathname !== '/' || url.search || url.hash) fail('Địa chỉ máy chủ chỉ gồm giao thức, tên máy và cổng.');
  return url.origin;
}

async function loadConnection() {
  try {
    const stored = JSON.parse(await fs.readFile(connectionFile, 'utf8'));
    const key = safeStorage.decryptString(Buffer.from(stored.key, 'base64'));
    if (/^[a-f0-9]{48}$/.test(key)) return { origin: serverOrigin(stored.origin), key };
  } catch {
    // A lost Windows profile key or corrupted file requires a new pairing.
  }
  return null;
}

async function request(origin, route, options = {}) {
  let response;
  try {
    response = await fetch(origin + route, { ...options, redirect: 'error', signal: AbortSignal.timeout(20000) });
  } catch {
    fail('Không kết nối được máy chủ Photo Booth. Hãy kiểm tra địa chỉ và mạng.', 503);
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    fail(result.error || 'Máy chủ Photo Booth không thể hoàn tất yêu cầu.', response.status);
  }
  return response;
}

async function actionRequest(origin, action, body, key) {
  const response = await request(origin, '/__booth/action/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Booth-Device': key } : {}) },
    body: JSON.stringify(body),
  });
  return response.json();
}

async function deviceAction(action, body = {}) {
  if (action === 'pair') {
    if (!pendingConnection || savedConnection) fail('Hãy xác minh access token trước.', 403);
    const { origin, accessToken } = pendingConnection;
    const { key, name } = await actionRequest(origin, action, { code: body.code, accessToken });
    if (!/^[a-f0-9]{48}$/.test(key)) fail('Máy chủ không trả về khóa ghép nối hợp lệ.', 502);
    const temp = connectionFile + '.tmp';
    await fs.writeFile(temp, JSON.stringify({ origin, key: safeStorage.encryptString(key).toString('base64') }));
    await fs.rename(temp, connectionFile);
    savedConnection = { origin, key };
    pendingConnection = null;
    return { name };
  }
  if (!deviceActions.has(action)) fail('Thao tác chỉ có trong quản trị web.', 403);
  if (!savedConnection) fail('Máy cần ghép nối trước.', 401);
  const connection = savedConnection;
  try {
    return await actionRequest(connection.origin, action, body, connection.key);
  } catch (error) {
    if (error.status === 401 && savedConnection === connection) {
      savedConnection = null;
      await fs.rm(connectionFile, { force: true });
    }
    throw error;
  }
}

function register(channel, handle) {
  ipcMain.handle('kiosk:' + channel, async (event, ...args) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame?.url !== entry
      || event.senderFrame !== event.sender.mainFrame) return { ok: false, status: 403, message: 'Nguồn yêu cầu không hợp lệ.' };
    try { return { ok: true, data: await handle(...args) }; }
    catch (error) { return { ok: false, status: error.status || 500, message: error.status
      ? error.message : 'Không thể hoàn tất thao tác trên máy chụp.' }; }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380, height: 860, minWidth: 700, minHeight: 560,
    title: 'MYFCam Photo Booth v4', backgroundColor: '#08130e',
    webPreferences: { preload: path.join(__dirname, 'kiosk-preload.cjs'), sandbox: true, contextIsolation: true },
  });
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const target = new URL(url);
    if (target.origin === savedConnection?.origin && /^\/booth-(?:payment|photos)\/[a-f0-9]{48}$/.test(target.pathname)) {
      void shell.openExternal(target.href).catch(() => {});
    }
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  if (entry.startsWith('file:')) void mainWindow.loadFile(localPage);
  else void mainWindow.loadURL(entry);
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  connectionFile = path.join(app.getPath('userData'), 'kiosk-v4-connection.json');
  await fs.mkdir(path.dirname(connectionFile), { recursive: true });
  savedConnection = await loadConnection();
  const kioskPermission = (contents, permission) => contents === mainWindow?.webContents
    && contents.getURL() === entry && ['media', 'fullscreen'].includes(permission);
  session.defaultSession.setPermissionCheckHandler(kioskPermission);
  session.defaultSession.setPermissionRequestHandler((contents, permission, reply) => reply(kioskPermission(contents, permission)));

  register('status', () => ({ origin: savedConnection?.origin || '', paired: Boolean(savedConnection) }));
  register('authorize', async ({ origin, accessToken }) => {
    if (savedConnection) fail('Máy đã ghép nối.', 409);
    const target = serverOrigin(origin);
    if (!safeStorage.isEncryptionAvailable()) fail('Windows chưa sẵn sàng lưu khóa ghép nối.', 503);
    const result = await actionRequest(target, 'authorize-machine', { accessToken });
    pendingConnection = { origin: target, accessToken };
    return { ...result, origin: target };
  });
  register('action', deviceAction);
  register('image', async (route) => {
    if (!savedConnection) fail('Máy cần ghép nối trước.', 401);
    if (typeof route !== 'string' || !/^\/(?:__booth\/(?:media\/PB[A-F0-9]{12}\/\d+|frame\/(?:frame|logo)-[a-f0-9]+\.(?:png|jpeg|webp))|api\/v1\/photobooth\/assets\/[\w/.-]+)(?:\?[^#]*)?$/.test(route)
      || route.includes('..')) fail('Đường dẫn ảnh không hợp lệ.');
    const { origin, key } = savedConnection;
    const headers = route.startsWith('/__booth/media/') ? { 'X-Booth-Device': key } : {};
    const response = await request(origin, route, { headers });
    const type = response.headers.get('content-type')?.split(';')[0] || '';
    if (!type.startsWith('image/')) fail('Máy chủ không trả về hình ảnh.', 502);
    return { bytes: await response.arrayBuffer(), type };
  });
  register('print', () => new Promise((resolve, reject) => {
    mainWindow.webContents.print({ printBackground: true, usePrinterDefaultPageSize: false,
      pageSize: { width: 100000, height: 150000 } }, (success, reason) => {
      if (success) resolve(true);
      else reject(Object.assign(new Error(reason || 'Không thể in ảnh.'), { status: 422 }));
    });
  }));
  createWindow();
});

app.on('window-all-closed', () => app.quit());
