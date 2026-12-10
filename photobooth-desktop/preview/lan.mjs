import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { request as proxyRequest } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import preview from './server.cjs';

const source = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.resolve(source, '..');
const repo = path.resolve(desktop, '..');
const backend = path.join(repo, 'backend');
const runtime = path.join(desktop, 'preview-data');
const storefront = path.join(runtime, 'storefront');
const database = path.join(runtime, 'booth-lan.sqlite');
const storage = path.join(runtime, 'laravel');
const addressInfo = Object.entries(networkInterfaces())
  .filter(([name]) => /wi-?fi|wlan|wireless/i.test(name)).flatMap(([, entries]) => entries)
  .find((entry) => entry.family === 'IPv4' && !entry.internal);
const ip = process.env.MYFCAM_BOOTH_LAN_IP || addressInfo?.address || '127.0.0.1';
const port = Number(process.env.MYFCAM_BOOTH_LAN_PORT || 5180);
const backendPort = Number(process.env.MYFCAM_BOOTH_PHP_PORT || 8018);
const certificate = process.env.MYFCAM_BOOTH_TLS_CERT;
const sslKey = process.env.MYFCAM_BOOTH_TLS_KEY;
const https = certificate && sslKey ? { cert: readFileSync(certificate), key: readFileSync(sslKey) } : false;
const protocol = https ? 'https' : 'http';
const publicOrigin = protocol + '://' + ip + ':' + port;
const backendOrigin = 'http://127.0.0.1:' + backendPort;
const php = process.env.PHP_BINARY || 'php';

function ipv4(address) {
  const parts = address.replace(/^::ffff:/, '').split('.');
  if (parts.length !== 4) return null;
  return parts.reduce((number, part) => ((number << 8) | Number(part)) >>> 0, 0);
}

function onLocalNetwork(address) {
  if (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) return true;
  const remote = ipv4(address || '');
  const local = ipv4(ip);
  const mask = ipv4(addressInfo?.netmask || '255.255.255.0');
  return remote !== null && local !== null && (remote & mask) === (local & mask);
}

mkdirSync(runtime, { recursive: true });
for (const folder of ['app/public', 'app/private', 'framework/cache', 'framework/views', 'framework/sessions', 'logs']) {
  mkdirSync(path.join(storage, folder), { recursive: true });
}
if (!existsSync(database)) writeFileSync(database, '');
const credentialsFile = path.join(runtime, 'credentials.json');
if (!existsSync(credentialsFile)) {
  writeFileSync(credentialsFile, JSON.stringify({
    appKey: 'base64:' + randomBytes(32).toString('base64'),
    ownerPassword: 'Booth-' + randomBytes(5).toString('hex') + '!',
    adminPassword: 'Store-' + randomBytes(5).toString('hex') + '!',
  }));
}
const credentials = JSON.parse(readFileSync(credentialsFile, 'utf8'));
const env = {
  ...process.env,
  MYFCAM_BOOTH_LAN_FIXTURES: 'enabled', MYFCAM_BOOTH_OWNER_PASSWORD: credentials.ownerPassword,
  MYFCAM_BOOTH_STOREFRONT_PASSWORD: credentials.adminPassword, LARAVEL_STORAGE_PATH: storage,
  APP_ENV: 'local', APP_KEY: credentials.appKey, APP_DEBUG: 'false',
  APP_URL: publicOrigin, FRONTEND_URL: publicOrigin, APP_CONFIG_CACHE: path.join(runtime, 'config.cache.php'),
  DB_CONNECTION: 'sqlite', DB_DATABASE: database, SESSION_DRIVER: 'database', CACHE_STORE: 'database',
  SESSION_COOKIE: 'myfcam_booth_lan_session', SESSION_DOMAIN: 'null', SESSION_SECURE_COOKIE: String(Boolean(https)),
  SANCTUM_STATEFUL_DOMAINS: [ip, 'localhost', '127.0.0.1'].map((host) => host + ':' + port).join(','),
  MAIL_MAILER: 'array', QUEUE_CONNECTION: 'sync',
  R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', R2_PRIVATE_ACCESS_KEY_ID: '', R2_PRIVATE_SECRET_ACCESS_KEY: '',
  R2_DESKTOP_ACCESS_KEY_ID: '', R2_DESKTOP_SECRET_ACCESS_KEY: '', R2_DESKTOP_ENDPOINT: '', R2_ENDPOINT: '',
  AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '',
  R2_PUBLIC_URL: publicOrigin + '/api/v1/photobooth/assets',
  PHOTOBOOTH_PUBLIC_DISK: 'public', PHOTOBOOTH_PRIVATE_DISK: 'local', DESKTOP_PHOTO_LOCAL_ENABLED: 'true',
  GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
  PAYMENT_BANK_NAME: 'Ngân hàng mô phỏng', PAYMENT_BANK_ACCOUNT: '1000000001', PAYMENT_BANK_HOLDER: 'MYFCAM BAN THU',
};

function run(command, args, cwd, environment = env) {
  const result = spawnSync(command, args, { cwd, env: environment, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' thất bại với mã ' + result.status);
}

run(php, ['artisan', 'migrate', '--force'], backend);
if (!existsSync(path.join(runtime, 'web-fixtures-ready'))) {
  run(php, ['artisan', 'db:seed', '--class=DatabaseSeeder', '--force'], backend);
  run(php, ['artisan', 'db:seed', '--class=AdminDashboardSeeder', '--force'], backend);
  run(php, ['artisan', 'db:seed', '--class=PhotoBoothDemoFrameSeeder', '--force'], backend);
  writeFileSync(path.join(runtime, 'web-fixtures-ready'), '');
}
run(php, [path.join(source, 'seed.php'), backend], backend);

if (!existsSync(path.join(storefront, 'index.html')) || process.argv.includes('--rebuild-web')) {
  run(process.execPath, [path.join(repo, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', storefront],
    repo, { ...process.env, VITE_API_BASE_URL: '/api/v1', VITE_PHOTOBOOTH_SERVER_URL: publicOrigin });
}

const phpRouter = existsSync(path.join(backend, 'server.php'))
  ? path.join(backend, 'server.php')
  : path.join(backend, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php');
const child = spawn(php, ['-S', '127.0.0.1:' + backendPort, phpRouter], {
  cwd: path.join(backend, 'public'), env, stdio: 'inherit', windowsHide: true,
});
child.on('error', (error) => { console.error(error); process.exit(1); });
child.on('exit', (code) => process.exit(code || 0));

const spaRoutes = /^\/(booth|admins|employee|activate-booth|booth-payment|booth-photos)(?:\/|$)/;
const viteRoutes = /^\/(?:src|@vite|@fs|@id|@react-refresh|node_modules)(?:\/|$)/;
const backendRoutes = /^\/(?:api|sanctum|up|storage|auth|desktop-photo-share|photobooth-share\.css|photobooth-share\.js)(?:\/|$)/;
const mime = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json', '.mp4': 'video/mp4',
  '.glb': 'model/gltf-binary', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
}));

function proxy(req, res) {
  const connection = proxyRequest(backendOrigin + req.url, {
    method: req.method,
    headers: { ...req.headers, host: req.headers.host, 'x-forwarded-proto': protocol },
  }, (incoming) => {
    res.writeHead(incoming.statusCode, incoming.headers);
    incoming.pipe(res);
  });
  connection.on('error', () => {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'API MYFCam thử đang khởi động.' }));
  });
  req.pipe(connection);
}

function storefrontMiddleware(req, res, next) {
  const url = new URL(req.url, publicOrigin);
  const pathname = decodeURIComponent(url.pathname);
  if (spaRoutes.test(pathname) || viteRoutes.test(pathname)) return next();
  if (backendRoutes.test(pathname)) return proxy(req, res);
  const filename = path.resolve(storefront, '.' + pathname);
  const served = filename.startsWith(storefront + path.sep) && existsSync(filename) && statSync(filename).isFile();
  if (!served && !req.headers.accept?.includes('text/html')) {
    res.writeHead(404);
    return res.end();
  }
  const file = served ? filename : path.join(storefront, 'index.html');
  res.writeHead(200, { 'Content-Type': mime.get(path.extname(file)) || 'application/octet-stream' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

const api = preview.createPreviewApi({
  directory: path.join(runtime, 'booth'), publicOrigin, backendOrigin, secret: credentials.appKey,
});
const vite = await createServer({
  root: desktop,
  mode: 'booth-preview',
  base: '/',
  server: {
    host: '::', port, strictPort: true, https,
    fs: {
      allow: [desktop],
      deny: ['**/.env*', '**/.git/**', '**/preview-data/**', '**/' + path.basename(desktop) + '/preview/**',
        '**/release/**', '**/electron/**', '**/*.{pem,crt,key,pfx}'],
    },
  },
  plugins: [{
    name: 'myfcam-booth-lan',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (onLocalNetwork(req.socket.remoteAddress)) return next();
        res.writeHead(403);
        res.end();
      });
      server.middlewares.use(api);
      server.middlewares.use(storefrontMiddleware);
    },
  }],
});
await vite.listen();
console.log('MYFCam Wi-Fi  ' + publicOrigin);
console.log('Booth        ' + publicOrigin + '/booth');
console.log('Admin        ' + publicOrigin + '/admins?section=admin');
console.log('Employee     ' + publicOrigin + '/employee');
console.log('Demo logins  ' + credentialsFile);
if (!https) console.log('Camera      ' + protocol + '://localhost:' + port + '/booth (LAN browsers can use the sample camera)');

async function close() {
  child.removeAllListeners('exit');
  child.kill();
  await vite.close();
  process.exit(0);
}
process.on('SIGINT', close);
process.on('SIGTERM', close);
