const { app, BrowserWindow, ipcMain, Menu, safeStorage, session, shell } = require('electron');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const deviceActions = new Set([
  'machine-state', 'checkout', 'order-status', 'cancel', 'choose-frame', 'record-shot', 'share', 'finish',
]);
const photoFormats = {
  png: { extension: 'png', signature: Buffer.from('89504e470d0a1a0a', 'hex') },
  jpeg: { extension: 'jpg', signature: Buffer.from('ffd8ff', 'hex') },
};
const localPage = path.join(__dirname, '..', 'dist', 'index.html');
const entry = !app.isPackaged && process.env.VITE_DEV_SERVER_URL
  ? new URL(process.env.VITE_DEV_SERVER_URL).href : pathToFileURL(localPage).href;
const serverAddress = process.env.PHOTOBOOTH_SERVER_URL || (app.isPackaged ? 'https://vyart.site' : 'http://localhost:5180');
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
  catch { fail('Địa chỉ máy chủ Photo Booth không hợp lệ.'); }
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
    fail('Không kết nối được máy chủ Photo Booth. Hãy kiểm tra kết nối mạng và thử lại.', 503);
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

async function savePhoto(format, bytes) {
  const photo = bytes instanceof ArrayBuffer
    ? Buffer.from(bytes)
    : ArrayBuffer.isView(bytes)
      ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : null;
  if (!Object.hasOwn(photoFormats, format) || !photo || photo.byteLength === 0
    || photo.byteLength > 100 * 1024 * 1024) fail('Dữ liệu ảnh không hợp lệ.');
  const { extension, signature } = photoFormats[format];
  if (!photo.subarray(0, signature.length).equals(signature)) fail('Dữ liệu ảnh sai định dạng.');

  const downloads = app.getPath('downloads');
  const filename = `MYFCam-PhotoBooth-${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
  const destination = path.join(downloads, filename);
  try {
    await fs.mkdir(downloads, { recursive: true });
    await fs.writeFile(destination, photo, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') await fs.rm(destination, { force: true }).catch(() => {});
    fail('Không lưu được ảnh vào thư mục Tải xuống. Vui lòng thử lại.', 500);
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
    title: `MYFCam Photo Booth v${app.getVersion()}`, backgroundColor: '#08130e',
    webPreferences: { preload: path.join(__dirname, 'kiosk-preload.cjs'), sandbox: true, contextIsolation: true },
  });
  mainWindow.on('page-title-updated', (event) => event.preventDefault());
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
  register('authorize', async (accessToken) => {
    if (savedConnection) fail('Máy đã ghép nối.', 409);
    const target = serverOrigin(serverAddress);
    if (!safeStorage.isEncryptionAvailable()) fail('Windows chưa sẵn sàng lưu khóa ghép nối.', 503);
    const result = await actionRequest(target, 'authorize-machine', { accessToken });
    pendingConnection = { origin: target, accessToken };
    return { ...result, origin: target };
  });
  register('action', deviceAction);
  register('save-photo', savePhoto);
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
  createWindow();
});

app.on('window-all-closed', () => app.quit());
