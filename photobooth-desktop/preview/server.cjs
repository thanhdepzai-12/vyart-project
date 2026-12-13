const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fixtureState } = require('./fixtures.cjs');
const { requestHttp } = require('./http.cjs');

const FIVE_MINUTES = 5 * 60 * 1000;
const SHIFT_DURATION = 12 * 60 * 60 * 1000;
const MAX_BODY = 64 * 1024 * 1024;
const PUBLIC_FIELDS = ['id', 'name', 'price', 'captureCount', 'prints', 'extraPrice', 'tags', 'active'];
const token = () => crypto.randomBytes(24).toString('hex');
const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');
const isPin = (value) => typeof value === 'string' && /^\d{4}$/.test(value);

function check(condition, status, message) {
  if (condition) return;
  throw Object.assign(new Error(message), { status });
}

function name(value, max = 100) {
  const clean = typeof value === 'string' ? value.trim() : '';
  check(clean.length > 0 && clean.length <= max, 422, 'Vui lòng nhập tên hợp lệ.');
  return clean;
}

function positive(value, min, max) {
  const number = Number(value);
  check(Number.isSafeInteger(number) && number >= min && number <= max, 422, 'Giá trị nằm ngoài khoảng cho phép.');
  return number;
}

async function readJson(request, limit = MAX_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    check(size <= limit, 413, 'Dữ liệu gửi lên quá lớn.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    check(false, 400, 'Dữ liệu gửi lên không hợp lệ.');
  }
}

function send(response, data, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

function readImage(dataUrl, pngOnly = false) {
  const match = typeof dataUrl === 'string' && /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  check(match && (!pngOnly || match[1] === 'png'), 422, 'Tệp ảnh không hợp lệ.');
  const image = Buffer.from(match[2], 'base64');
  check(image.length <= 12 * 1024 * 1024, 413, 'Tệp ảnh vượt quá 12 MB.');
  const valid = {
    png: image.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
    jpeg: image.subarray(0, 2).toString('hex') === 'ffd8',
    webp: image.subarray(0, 4).toString() === 'RIFF' && image.subarray(8, 12).toString() === 'WEBP',
  };
  check(valid[match[1]], 422, 'Tệp ảnh không hợp lệ.');
  return { image, extension: match[1] };
}

function writeImage(dir, filename, dataUrl, pngOnly = false) {
  const { image, extension } = readImage(dataUrl, pngOnly);
  const file = filename + '.' + extension;
  fs.writeFileSync(path.join(dir, file), image);
  return file;
}

function isOwnerSession(session) {
  return session?.role === 'admin' && !session.employeeId;
}

function retireEmployeeAccess(state, shifts) {
  const removedShifts = [...shifts].filter(([, session]) => !isOwnerSession(session));
  const hasRoster = Boolean(state && Object.hasOwn(state, 'employees'));
  if (hasRoster) delete state.employees;
  for (const [id] of removedShifts) shifts.delete(id);
  return hasRoster || removedShifts.length > 0;
}

function backupEmployeeState(file) {
  fs.writeFileSync(file + '.before-employee-removal-' + token(), fs.readFileSync(file), { mode: 0o600, flag: 'wx' });
}

function createPreviewApi({ directory, publicOrigin, backendOrigin, hosted = null, qrCode = require('qrcode'), sharp = require('sharp') }) {
  const media = path.join(directory, 'media');
  if (!hosted || hosted.state) fs.mkdirSync(media, { recursive: true });
  const dataFile = path.join(directory, 'state.json');
  const state = hosted ? hosted.state ?? fixtureState() : fs.existsSync(dataFile) ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : fixtureState();
  const shifts = hosted?.shifts ?? new Map();
  const attempts = hosted?.attempts ?? new Map();
  const scopedToken = () => hosted ? hosted.workspace + token().slice(24) : token();
  if (!hosted && retireEmployeeAccess(state, shifts) && fs.existsSync(dataFile)) {
    backupEmployeeState(dataFile);
  }

  function persist() {
    if (hosted) return;
    const temp = dataFile + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temp, dataFile);
  }

  function find(list, id) {
    const item = list.find((entry) => entry.id === id);
    check(item, 404, 'Không tìm thấy dữ liệu.');
    return item;
  }

  function activeOrder(machineId) {
    return state.orders.find((order) => order.machineId === machineId
      && ['waiting', 'short', 'authorized', 'review'].includes(order.status));
  }

  function refreshExpiry() {
    let changed = false;
    for (const order of state.orders) {
      if (order.status === 'waiting' && !order.sepay && order.expiresAt <= Date.now()) {
        order.status = 'expired';
        changed = true;
      }
    }
    if (changed) persist();
  }

  function frameChoices(pack) {
    return state.frames.filter((frame) => frame.visible !== false && frame.photo_count <= pack.captureCount
      && (pack.frames.includes(frame.frameKey) || pack.tags.includes(frame.categoryKey)));
  }

  function packageView(pack) {
    const view = Object.fromEntries(PUBLIC_FIELDS.map((field) => [field, pack[field]]));
    return { ...view, allowedFrames: frameChoices(pack) };
  }

  function publicPackages() {
    return state.packages.filter((pack) => pack.active).map(packageView).filter((pack) => pack.allowedFrames.length > 0);
  }

  function machineView(machine, includeCode = false) {
    const current = activeOrder(machine.id);
    return {
      id: machine.id, name: machine.name, paired: Boolean(machine.tokenHash),
      online: Date.now() - machine.lastSeen < 16000, order: current?.id || null,
      status: current?.status || null, ...(includeCode ? { pairCode: machine.pairCode, accessIssued: Boolean(machine.accessHash) } : {}),
    };
  }

  function orderView(order, device = false) {
    const { id, machineId, status, amount, received, pack, expiresAt, createdAt, finishedAt, selectedFrame, printCount, rawPhotos, merged, shareToken } = order;
    return {
      id, machineId, status, amount, received, expiresAt, createdAt, finishedAt, printCount,
      sepay: Boolean(order.sepay),
      pack: { name: pack.name, captureCount: pack.captureCount },
      ...(device ? {
        pack, selectedFrame, photos: rawPhotos?.map((_, index) => '/__booth/media/' + id + '/' + index),
        canRetake: status === 'authorized',
        share: shareToken ? '/booth-photos/' + shareToken : null,
      } : { canShare: status === 'review' && Boolean(merged || rawPhotos?.length) }),
    };
  }

  function kiosk(request) {
    const key = request.headers['x-booth-device'];
    const machine = key && state.machines.find((item) => item.tokenHash === digest(key));
    check(machine, 401, 'Máy cần ghép nối với cửa hàng.');
    machine.lastSeen = Date.now();
    return machine;
  }

  function pendingMachine(request, accessToken) {
    throttle('machine-access:' + request.socket.remoteAddress, 16);
    check(typeof accessToken === 'string' && /^MFC-DEVICE-[a-f0-9]{48}$/.test(accessToken), 422, 'Access token của máy không hợp lệ.');
    const hash = digest(accessToken);
    const machine = state.machines.find((item) => !item.tokenHash && item.pairCode && item.accessHash === hash);
    check(machine, 403, 'Access token đã được dùng hoặc không còn hiệu lực. Hãy cấp token mới trên web.');
    return machine;
  }

  function ownerSession(request) {
    const key = request.headers['x-booth-shift'];
    const current = shifts.get(key);
    if (!isOwnerSession(current) || !(current.expiresAt > Date.now())) {
      shifts.delete(key);
      check(false, 401, 'Vui lòng đăng nhập quản trị buồng chụp.');
    }
    return current;
  }

  function throttle(key, max = 8) {
    const now = Date.now();
    if (attempts.size > 300) {
      for (const [item, hit] of attempts) if (hit.until <= now) attempts.delete(item);
    }
    const hit = attempts.get(key);
    if (!hit || hit.until <= now) {
      attempts.set(key, { count: 1, until: now + 60000 });
      return;
    }
    check(hit.count < max, 429, 'Bạn thử lại sau một phút.');
    hit.count += 1;
  }

  function createOrder(machine, packId, extra, sepay = false) {
    check(!activeOrder(machine.id), 409, 'Buồng đang có một phiên chưa kết thúc.');
    const pack = publicPackages().find((item) => item.id === packId);
    check(pack, 422, 'Gói chụp này không còn khả dụng.');
    const extraPrints = positive(extra ?? 0, 0, 9);
    check(!extraPrints || pack.extraPrice > 0, 422, 'Gói này không bán thêm bản in.');
    const order = {
      id: 'PB' + crypto.randomBytes(6).toString('hex').toUpperCase(), machineId: machine.id,
      status: 'waiting', pack, amount: pack.price + extraPrints * pack.extraPrice,
      ...(sepay ? { sepay: true, checkoutPending: true, packageId: packId, extraPrints } : {}),
      printCount: pack.prints + extraPrints, received: 0, createdAt: Date.now(),
      expiresAt: Date.now() + FIVE_MINUTES, paymentToken: scopedToken(), bank: { ...state.bank },
    };
    state.orders.unshift(order);
    persist();
    return order;
  }

  function receive(order, amount, via, who = null) {
    order.received += amount;
    order.status = order.received >= order.amount ? 'authorized' : 'short';
    order.payments ||= [];
    order.payments.push({ amount, via, who, at: Date.now() });
    persist();
    return order;
  }

  async function boothPayment(order, operation) {
    check(hosted?.sepaySecret?.length >= 32, 503, 'Chủ booth cần cấu hình kết nối nhận thanh toán.');
    const result = await requestHttp(backendOrigin + '/api/v1/sepay/internal/booth', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json',
        Authorization: 'Bearer ' + hosted.sepaySecret },
      body: JSON.stringify({ workspace: hosted.workspace, license_key: state.access.key,
        order: order.id, operation, amount: order.amount, label: order.pack.name }),
    });
    check(result.ok, result.status >= 400 && result.status < 600 ? result.status : 503,
      'Chưa thể xử lý thanh toán. Vui lòng thử lại hoặc liên hệ chủ booth.');
    const payment = (await result.json()).data;
    order.expiresAt = Date.parse(payment.expires_at);
    if (order.checkoutPending) {
      order.checkoutPending = false;
      order.bank = { bank: payment.name, holder: payment.holder, account: payment.account };
    }
    if (order.received === 0 && ['waiting', 'expired'].includes(order.status)) {
      const another = activeOrder(order.machineId);
      if (payment.state === 'paid') {
        if (another && another.id !== order.id) order.status = 'payment_review';
        else receive(order, order.amount, 'sepay');
      } else if (payment.state === 'review') order.status = 'payment_review';
      else if (payment.state === 'expired') order.status = 'expired';
      else if (payment.state === 'canceled') order.status = 'canceled';
    }
    return payment;
  }

  async function licenseApi(endpoint, parameters) {
    const result = await requestHttp(backendOrigin + '/api/v1/licenses/' + endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(parameters),
    });
    check(result.status !== 429, 429, 'Bạn thử lại sau một phút.');
    check(result.ok, 422, 'Không thể xác minh mã với MYFCam.');
    return (await result.json()).data;
  }

  function frameData() {
    return { frames: state.frames, categories: state.categories, config: { ...state.config, localCategories: state.categories } };
  }

  function sharePayload(order) {
    order.shareToken ||= scopedToken();
    persist();
    const shareUrl = publicOrigin + '/booth-photos/' + order.shareToken;
    return qrCode.toDataURL(shareUrl, { width: 250, margin: 2 }).then((qrDataUrl) => ({ shareUrl, qrDataUrl }));
  }

  function selectGallery(request, payload) {
    ownerSession(request);
    const entries = state.orders.filter((order) => order.merged && !state.deletedGallery.includes(order.id));
    const photos = entries.map((order) => ({
      id: order.id, filename: order.merged, frameName: order.selectedFrame?.name, frameSource: 'local',
      createdAt: new Date(order.createdAt).toISOString(),
      size: order.fileSize,
      date: new Date(order.createdAt).toISOString().slice(0, 10),
      dateFolder: new Date(order.createdAt).toISOString().slice(0, 10),
      thumbUrl: '/__booth/admin-media/' + order.id + (order.thumbnail ? '?thumb=1' : ''),
      url: '/__booth/admin-media/' + order.id,
    })).filter((item) => !payload.dateFilter || item.dateFolder === payload.dateFilter);
    const start = Math.max(0, (Number(payload.page || 1) - 1) * 20);
    return { photos: photos.slice(start, start + 20), lastPage: Math.max(1, Math.ceil(photos.length / 20)), localGallery: true };
  }

  async function cloudPhotoRequest(suffix, options = {}) {
    const result = await fetch(backendOrigin + '/api/v1/desktop/photos' + suffix, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(18000),
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + state.access.key,
        'X-MYFCam-Device': state.access.device,
      },
    });
    if (!result.ok) {
      const json = await result.json().catch(() => ({}));
      const status = result.status === 404 ? 404 : result.status === 403 ? 403 : 503;
      check(false, status, json.message || 'Kho ảnh riêng chưa phản hồi. Vui lòng thử lại.');
    }
    return result;
  }

  async function saveMerged(order, source, finalize) {
    const image = sharp(source, { limitInputPixels: 24_000_000 }).autoOrient();
    const [webp, thumbnail] = await Promise.all([
      image.clone().webp({ lossless: true }).toBuffer(),
      image.clone().resize({ width: 300, height: 450, fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer(),
    ]);
    const generation = digest(webp).slice(0, 16);
    const merged = order.id + '-' + generation + '.webp';
    const thumb = order.id + '-' + generation + '-thumb.webp';
    const store = async (filename, bytes) => {
      const destination = path.join(media, filename);
      if (fs.existsSync(destination)) return;
      const temporary = destination + '.' + token().slice(0, 12) + '.tmp';
      try {
        await fs.promises.writeFile(temporary, bytes, { mode: 0o600 });
        await fs.promises.rename(temporary, destination);
      } finally {
        await fs.promises.rm(temporary, { force: true });
      }
    };
    await Promise.all([store(merged, webp), store(thumb, thumbnail)]);
    let cloudId;
    if (hosted && finalize) {
      const hex = digest(hosted.workspace + ':' + order.id + ':' + generation);
      const uploadId = hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16)
        + '-8' + hex.slice(17, 20) + '-' + hex.slice(20, 32);
      const png = await image.png().toBuffer();
      const body = new FormData();
      body.set('upload_id', uploadId);
      body.set('photo', new Blob([png], { type: 'image/png' }), order.id + '.png');
      const response = await cloudPhotoRequest('', { method: 'POST', body });
      cloudId = (await response.json()).data?.id;
      check(Number.isSafeInteger(cloudId), 503, 'Kho ảnh chưa xác nhận đã lưu. Vui lòng thử lại.');
    }
    order.merged = merged;
    order.thumbnail = thumb;
    order.fileSize = webp.length;
    if (cloudId) order.cloudPhotoId = cloudId;
  }

  async function exportPhoto(response, file, format, cloudId = null) {
    check(format === 'png' || format === 'jpeg', 422, 'Chỉ hỗ trợ tải PNG hoặc JPEG.');
    let bytes;
    if (cloudId) {
      const payload = await cloudPhotoRequest('/' + cloudId + '/download?format=' + format);
      const url = new URL((await payload.json()).data.url, backendOrigin);
      check(url.origin === new URL(backendOrigin).origin, 502, 'Địa chỉ tải ảnh không hợp lệ.');
      const result = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(18000) });
      check(result.ok && result.headers.get('Content-Type')?.split(';')[0] === 'image/' + format,
        503, 'Không thể xuất ảnh từ kho. Vui lòng thử lại.');
      bytes = Buffer.from(await result.arrayBuffer());
    } else {
      check(file && fs.existsSync(path.join(media, file)), 404, 'Ảnh chưa có hoặc đã được gỡ.');
      const image = sharp(await fs.promises.readFile(path.join(media, file)), { limitInputPixels: 24_000_000 }).autoOrient();
      bytes = await (format === 'png' ? image.png() : image.flatten({ background: '#fff' }).jpeg({ quality: 95 })).toBuffer();
    }
    const extension = format === 'jpeg' ? 'jpg' : 'png';
    response.writeHead(200, {
      'Content-Type': 'image/' + format, 'Content-Length': bytes.length, 'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment; filename="' + path.parse(file).name + '.' + extension + '"',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(bytes);
  }

  function mediaUrl(response, file, download = false) {
    check(file && fs.existsSync(path.join(media, file)), 404, 'Ảnh chưa có hoặc đã được gỡ.');
    response.writeHead(200, {
      'Content-Type': 'image/' + file.split('.').at(-1), 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(download ? { 'Content-Disposition': 'attachment; filename="' + file + '"' } : {}),
    });
    fs.createReadStream(path.join(media, file)).pipe(response);
  }

  async function action(request, key, payload) {
    refreshExpiry();
    const currentSession = shifts.get(request.headers['x-booth-shift']);
    if (key === 'bootstrap') return {
      activated: Boolean(state.access),
      ...(hosted && state.access && !(isOwnerSession(currentSession) && currentSession.expiresAt > Date.now()) ? {} : {
        ...frameData(), license: { valid: Boolean(state.access) },
        stats: { totalPhotos: state.orders.filter((order) => order.merged).length },
      }),
    };
    if (key === 'activate') {
      check(hosted || !state.access, 409, 'Cửa hàng thử đã được kết nối.');
      throttle('activate:' + request.socket.remoteAddress, 5);
      const inputKey = typeof payload.key === 'string' ? payload.key.trim() : '';
      check(/^MFC-[a-f0-9]{48}$/.test(inputKey), 422, 'Mã access API không hợp lệ.');
      const access = { key: inputKey, device: hosted ? 'booth-' + hosted.workspace : 'preview-' + token() };
      const verification = hosted ? { ...access, workspace: hosted.workspace } : access;
      const license = await licenseApi('verify', verification);
      check(license?.valid, 403, 'Mã kích hoạt không hợp lệ hoặc đã hết hạn.');
      check(hosted || !state.access, 409, 'Cửa hàng thử đã được kết nối.');
      if (hosted && state.access?.key !== inputKey) shifts.clear();
      state.access = access;
      if (hosted) state.license = { valid: true, expiresAt: license.expires_at, checkedAt: Date.now() };
      persist();
      return { ok: true, config: frameData().config, license: { valid: true }, ...frameData() };
    }
    check(state.access, 403, 'Cửa hàng cần kết nối tài khoản MYFCam trước.');
    if (hosted) {
      const license = state.license;
      if (!license || license.checkedAt + 600000 < Date.now()) {
        const verification = await licenseApi('verify', { ...state.access, workspace: hosted.workspace });
        state.license = { valid: verification.valid, expiresAt: verification.expires_at, checkedAt: Date.now() };
      }
      check(state.license.valid && (!state.license.expiresAt || Date.parse(state.license.expiresAt) > Date.now()),
        403, 'Bản quyền không còn hiệu lực. Hãy kiểm tra trong tài khoản MYFCam.');
    }
    if (key === 'login') {
      check(payload.role === 'admin', 403, 'Cần đăng nhập bằng PIN của chủ cửa hàng.');
      throttle('login:' + request.socket.remoteAddress);
      if (shifts.size > 200) for (const [item, current] of shifts) if (current.expiresAt <= Date.now()) shifts.delete(item);
      check(isPin(payload.pin), 422, 'PIN cần đúng 4 chữ số.');
      check((await licenseApi('desktop-pin/verify', { ...state.access, pin: payload.pin }))?.valid, 403, 'PIN quản trị không đúng.');
      const key = token();
      const session = { role: 'admin', name: 'Quản trị viên', expiresAt: Date.now() + SHIFT_DURATION };
      shifts.set(key, session);
      return { key, role: session.role, name: session.name };
    }
    if (key === 'logout') {
      shifts.delete(request.headers['x-booth-shift']);
      return {};
    }
    if (key === 'authorize-machine') {
      return { machineName: pendingMachine(request, payload.accessToken).name };
    }
    if (key === 'pair') {
      const machine = pendingMachine(request, payload.accessToken);
      check(machine.pairCode === payload.code, 403, 'Mã ghép nối không đúng với access token của buồng.');
      const key = scopedToken();
      Object.assign(machine, { pairCode: null, accessHash: null, tokenHash: digest(key), lastSeen: Date.now() });
      persist();
      return { key, name: machine.name };
    }
    if (key === 'machine-state') {
      const machine = kiosk(request);
      const order = activeOrder(machine.id);
      if (order?.sepay && order.status === 'waiting' && !order.checkoutPending && Date.now() - (order.payCheckedAt ?? 0) >= 4000) {
        order.payCheckedAt = Date.now();
        await boothPayment(order, 'view');
      }
      return { machine: machineView(machine), packages: publicPackages(), order: order ? orderView(order, true) : null,
        config: { branding: state.config.branding }, categories: state.categories };
    }
    if (key === 'checkout') {
      const machine = kiosk(request);
      if (hosted?.sepay) {
        let order = activeOrder(machine.id);
        if (order) {
          check(order.sepay && order.packageId === payload.packageId && order.extraPrints === (payload.extraPrints ?? 0),
            409, 'Buồng đang có một yêu cầu thanh toán khác.');
        } else {
          order = createOrder(machine, payload.packageId, payload.extraPrints, true);
          hosted.complete(state);
        }
        await boothPayment(order, order.checkoutPending ? 'create' : 'view');
        return orderView(order, true);
      }
      const order = createOrder(machine, payload.packageId, payload.extraPrints);
      return orderView(order, true);
    }
    if (key === 'payment-view' || key === 'simulate-payment') {
      check(!hosted || key === 'payment-view', 404, 'Không tìm thấy.');
      const order = state.orders.find((item) => item.paymentToken === payload.paymentToken);
      check(order, 404, 'Không tìm thấy QR thanh toán.');
      if (order.sepay) {
        const payment = await boothPayment(order, order.checkoutPending ? 'create' : 'view');
        return { ...orderView(order), bank: order.bank, payment, simulated: false };
      }
      if (key === 'simulate-payment') {
        check(order.status === 'waiting', 409, 'QR đã được xử lý hoặc hết hạn.');
        receive(order, positive(payload.amount, 1, order.amount), 'simulated');
      }
      return { ...orderView(order), bank: order.bank, simulated: !hosted };
    }
    if (['order-status', 'cancel', 'choose-frame', 'record-shot', 'share', 'finish'].includes(key)) {
      const machine = kiosk(request);
      const order = find(state.orders, payload.id);
      check(order.machineId === machine.id, 403, 'Phiên thuộc buồng khác.');
      if (key === 'order-status') {
        const payUrl = publicOrigin + '/booth-payment/' + order.paymentToken;
        if (order.sepay) {
          const payment = await boothPayment(order, order.checkoutPending ? 'create' : 'view');
          return { ...orderView(order, true), payUrl, bank: order.bank, payment, qrDataUrl: payment.qr_url };
        }
        return { ...orderView(order, true), payUrl, bank: order.bank,
          qrDataUrl: order.status === 'waiting' ? await qrCode.toDataURL(payUrl, { width: 280, margin: 2 }) : null };
      }
      if (key === 'cancel') {
        check(order.status === 'waiting' && order.received === 0, 409, 'Phiên đã nhận tiền. Vui lòng liên hệ cửa hàng.');
        if (order.sepay) {
          try {
            await boothPayment(order, 'cancel');
          } catch (error) {
            if (!order.checkoutPending || error.status !== 404) throw error;
          }
        }
        order.status = 'canceled';
      }
      if (key === 'choose-frame') {
        check(order.status === 'authorized' && !order.selectedFrame, 409, 'Khung chụp đã được chọn.');
        order.selectedFrame = find(order.pack.allowedFrames, payload.frameKey);
      }
      if (key === 'record-shot') {
        const index = positive(payload.index, 0, order.pack.captureCount - 1);
        if (order.rawPhotos?.[index] && payload.retake !== true) return orderView(order, true);
        check(order.status === 'authorized' && order.selectedFrame, 409, 'Phiên chưa sẵn sàng chụp.');
        order.rawPhotos ||= [];
        if (payload.retake === true) {
          check(order.rawPhotos[index], 409, 'Ô ảnh này chưa được chụp.');
          const replacement = order.id + '-raw-' + index + '-' + token().slice(0, 12);
          order.rawPhotos[index] = writeImage(media, replacement, payload.dataUrl);
        } else {
          check(index === order.rawPhotos.length, 409, 'Ảnh cần được chụp theo thứ tự.');
          order.rawPhotos.push(writeImage(media, order.id + '-raw-' + index, payload.dataUrl));
        }
        if (order.rawPhotos.length === order.pack.captureCount) order.status = 'review';
      }
      if (key === 'share' || key === 'finish') {
        if (key === 'finish' && order.status === 'finished') return orderView(order, true);
        check(order.status === 'review', 409, 'Phiên đã kết thúc hoặc chưa chụp xong.');
        if (payload.dataUrl) await saveMerged(order, readImage(payload.dataUrl).image, key === 'finish');
        else if (key === 'finish' && order.merged && !order.cloudPhotoId) {
          await saveMerged(order, await fs.promises.readFile(path.join(media, order.merged)), true);
        }
        if (key === 'share') return sharePayload(order);
        order.status = 'finished';
        order.finishedAt = Date.now();
        order.shareToken = null;
      }
      persist();
      return orderView(order, true);
    }
    const owner = ownerSession(request);
    if (key === 'operations') {
      return {
        packages: state.packages, machines: state.machines.map((machine) => machineView(machine, true)),
        orders: state.orders.slice(0, 100).map((order) => orderView(order)), frames: state.frames, categories: state.categories,
        manualPayment: Boolean(hosted),
        sepaySettingsUrl: hosted?.sepay ? backendOrigin + '/profile?tab=photobooth&payments=sepay' : null,
        bank: state.bank,
      };
    }
    if (key === 'cash-open' || key === 'cash-remainder' || key === 'share-order' || key === 'confirm-payment') {
      if (key === 'cash-open') {
        const machine = find(state.machines, payload.machineId);
        check(machine.tokenHash, 422, 'Ghép nối buồng trước khi mở phiên.');
        const order = createOrder(machine, payload.packageId, payload.extraPrints);
        return orderView(receive(order, order.amount, 'cash', owner.name));
      }
      const order = find(state.orders, payload.id);
      if (key === 'confirm-payment') {
        check(hosted && !order.sepay && order.status === 'waiting', 409, 'Phiên đã được xử lý hoặc hết hạn.');
        return orderView(receive(order, order.amount, 'transfer', owner.name));
      }
      if (key === 'share-order') {
        check(order.status === 'review', 409, 'QR tải ảnh đã hết hạn.');
        return sharePayload(order);
      }
      check(order.status === 'short', 409, 'Phiên không có khoản thanh toán thiếu.');
      return orderView(receive(order, order.amount - order.received, 'cash', owner.name));
    }
    if (key === 'issue-machine-access') {
      const machine = find(state.machines, payload.id);
      check(!machine.tokenHash && machine.pairCode, 409, 'Buồng đã kết nối. Hãy chọn Ghép máy mới để cấp token mới.');
      const accessToken = 'MFC-DEVICE-' + scopedToken();
      machine.accessHash = digest(accessToken);
      persist();
      return { accessToken };
    }
    if (key === 'save-package') {
      const existing = payload.id ? find(state.packages, payload.id) : null;
      const tags = [...new Set(payload.tags || [])].filter((id) => state.categories.some((category) => category.id === id));
      const frames = [...new Set(payload.frames || [])].filter((id) => state.frames.some((frame) => frame.frameKey === id));
      const pack = {
        id: existing?.id || token().slice(0, 12), name: name(payload.name), tags, frames,
        captureCount: positive(payload.captureCount, 1, 12), price: positive(payload.price, 1000, 10000000),
        prints: positive(payload.prints, 1, 9), extraPrice: positive(payload.extraPrice, 0, 1000000),
        active: payload.active !== false,
      };
      check(frameChoices(pack).length, 422, 'Hãy chọn ít nhất một khung đủ số ảnh trong gói.');
      if (existing) Object.assign(existing, pack);
      else state.packages.push(pack);
    } else if (key === 'delete-package') {
      find(state.packages, payload.id);
      state.packages = state.packages.filter((pack) => pack.id !== payload.id);
    } else if (key === 'bank') {
      const account = String(payload.account || '').replace(/\s/g, '');
      check(/^\d{4,30}$/.test(account), 422, 'Số tài khoản không hợp lệ.');
      state.bank = { bank: name(payload.bank), account, holder: name(payload.holder) };
    } else if (key === 'machine') {
      const existing = payload.id ? find(state.machines, payload.id) : null;
      const label = name(payload.name);
      if (existing) {
        existing.name = label;
        if (payload.reset) {
          check(!activeOrder(existing.id), 409, 'Kết thúc phiên hiện tại trước khi ghép nối máy mới.');
          Object.assign(existing, { tokenHash: null, pairCode: null, accessHash: null, lastSeen: 0 });
        }
      }
      const machine = existing || { id: token().slice(0, 12), name: label, lastSeen: 0 };
      if (!machine.tokenHash && !machine.pairCode) {
        do { machine.pairCode = String(crypto.randomInt(100000, 1000000)); }
        while (state.machines.some((item) => item !== machine && item.pairCode === machine.pairCode));
      }
      if (!existing) state.machines.push(machine);
    } else if (key === 'delete-machine') {
      const machine = find(state.machines, payload.id);
      check(!activeOrder(machine.id), 409, 'Buồng đang có phiên hoạt động.');
      state.machines = state.machines.filter((item) => item.id !== machine.id);
    } else if (key === 'move-order') {
      const order = find(state.orders, payload.id);
      const machine = find(state.machines, payload.machineId);
      check(['short', 'authorized'].includes(order.status) && !order.selectedFrame, 409, 'Chỉ chuyển buồng trước khi khách chọn khung.');
      check(machine.tokenHash && !activeOrder(machine.id), 409, 'Buồng đích chưa ghép nối hoặc đang bận.');
      order.machineId = machine.id;
    } else {
      return legacy(request, key, payload);
    }
    persist();
    return { ok: true };
  }

  async function legacy(request, key, payload) {
    if (key === 'listSavedPhotos') return selectGallery(request, payload);
    if (key === 'deleteSavedPhoto') {
      const order = find(state.orders, payload.id);
      if (order.cloudPhotoId) await cloudPhotoRequest('/' + order.cloudPhotoId, { method: 'DELETE' });
      state.deletedGallery.push(payload.id);
    } else if (key === 'updateSettings') {
      const { shopName, wordmark, subtitle, auraColor, defaultCountdown, removeLogo, logoDataUrl } = payload.branding || {};
      const branding = Object.fromEntries(Object.entries({ shopName, wordmark, subtitle, auraColor, defaultCountdown }).filter(([, value]) => value !== undefined));
      if (logoDataUrl) branding.logoUrl = '/__booth/frame/' + writeImage(media, 'logo-' + (hosted?.workspace || '') + token().slice(0, 12), logoDataUrl);
      if (removeLogo) branding.logoUrl = null;
      state.config.branding = { ...state.config.branding, ...branding };
    } else if (key === 'saveLocalCategory') {
      const id = token().slice(0, 12);
      state.categories.push({ id, slug: id, name: name(payload.name), source: 'local' });
    } else if (key === 'deleteLocalCategory') {
      check(!state.frames.some((frame) => frame.categoryKey === payload.id), 409, 'Danh mục còn chứa khung ảnh.');
      state.categories = state.categories.filter((category) => category.id !== payload.id);
    } else if (key === 'toggleFrameVisibility') {
      const frame = find(state.frames, payload.frameKey);
      frame.visible = frame.visible === false;
    } else if (key === 'deleteCustomFrame') {
      find(state.frames, payload.id);
      state.frames = state.frames.filter((frame) => frame.id !== payload.id);
    } else if (key === 'duplicateCustomFrame') {
      const frame = find(state.frames, payload.id);
      const id = token().slice(0, 12);
      state.frames.push({ ...frame, id, frameKey: id, name: frame.name + ' (bản sao)' });
    } else if (key === 'saveCustomFrame') {
      const id = payload.id || token().slice(0, 12);
      const existing = payload.id ? find(state.frames, id) : null;
      const category = find(state.categories, payload.category_id);
      const layout = payload.layout_config;
      const width = positive(payload.canvas_width, 1, 8000);
      const height = positive(payload.canvas_height, 1, 8000);
      check(layout && Array.isArray(layout.slots) && layout.slots.length > 0 && layout.slots.length <= 12
        && layout.slots.every((slot) => Number.isInteger(slot.captureIndex) && slot.captureIndex >= 0 && slot.captureIndex < 12
          && ['x', 'y', 'width', 'height'].every((field) => Number.isFinite(slot[field]))
          && slot.x >= 0 && slot.y >= 0 && slot.width > 0 && slot.height > 0), 422, 'Bố cục khung không hợp lệ.');
      const photoCount = Math.max(...layout.slots.map((slot) => slot.captureIndex)) + 1;
      const image = payload.pngDataUrl ? '/__booth/frame/' + writeImage(media, 'frame-' + (hosted?.workspace || '') + token().slice(0, 12), payload.pngDataUrl, true) : existing?.frame_url;
      check(image, 422, 'Hãy chọn tệp PNG.');
      const frame = {
        id, frameKey: id, name: name(payload.name), description: String(payload.description || '').slice(0, 500),
        category, categoryKey: category.id, category_id: category.id, source: 'custom',
        visible: existing?.visible !== false, is_featured: Boolean(payload.is_featured), frame_url: image, thumbnail_url: image,
        photo_count: photoCount, canvas_width: width, canvas_height: height,
        layout_config: { ...layout, canvas: { width, height }, photoCount },
      };
      if (existing) Object.assign(existing, frame);
      else state.frames.push(frame);
    } else if (key === 'syncWebFrames') {
      const result = await requestHttp(backendOrigin + '/api/v1/photobooth/frames?per_page=50');
      check(result.ok, 503, 'Không thể đồng bộ kho khung web.');
      const response = await result.json();
      const resources = response.data?.items || response.data || [];
      const frames = resources.map((item) => {
        const original = item.category;
        const category = original ? { ...original, id: 'web-' + original.id, source: 'web' } : null;
        if (category && !state.categories.some((entry) => entry.id === category.id)) state.categories.push(category);
        const id = 'web-' + item.id;
        return { ...item, id, frameKey: id, category, category_id: category?.id, categoryKey: category?.id, source: 'web',
          visible: state.frames.find((entry) => entry.id === id)?.visible !== false };
      });
      state.frames = [...state.frames.filter((frame) => frame.source !== 'web'), ...frames];
      persist();
      return { ...frameData(), ok: true, message: 'Đã tải ' + frames.length + ' khung từ web.', syncMeta: { lastSyncedAt: new Date().toISOString() } };
    } else if (key === 'recheck-license') {
      const license = await licenseApi('verify', state.access);
      return { ok: license.valid, license: { valid: license.valid, expiresAt: license.expires_at, lastVerifiedAt: new Date().toISOString() } };
    } else {
      check(false, 404, 'Thao tác không có trong bản thử.');
    }
    persist();
    return { ok: true, ...frameData() };
  }

  if (!hosted) persist();
  return async function handle(request, response, next, parsedPayload = undefined) {
    const url = new URL(request.url, 'http://preview');
    if (hosted) url.pathname = hosted.pathname;
    if (!url.pathname.startsWith('/__booth/')) return next();
    try {
      const [, , route, id, index] = url.pathname.split('/');
      if (request.method === 'POST' && route === 'action') {
        check(!request.headers.origin || (hosted ? request.headers.origin === publicOrigin
          : new URL(request.headers.origin).host === request.headers.host), 403, 'Nguồn yêu cầu không hợp lệ.');
        const result = await action(request, id, parsedPayload ?? await readJson(request));
        hosted?.complete(state);
        return send(response, result);
      }
      if (route === 'frame') {
        check(/^(?:frame|logo)-[a-f0-9]+\.(png|jpeg|webp)$/.test(id), 404, 'Không tìm thấy khung.');
        return mediaUrl(response, id);
      }
      if (route === 'media') {
        const order = find(state.orders, id);
        const machine = kiosk(request);
        check(order.machineId === machine.id && ['authorized', 'review'].includes(order.status), 403, 'Phiên không còn mở tại buồng này.');
        return mediaUrl(response, order.rawPhotos?.[Number(index)]);
      }
      if (route === 'admin-media') {
        ownerSession(request);
        check(!state.deletedGallery.includes(id), 404, 'Ảnh đã được gỡ.');
        const order = find(state.orders, id);
        const format = url.searchParams.get('format');
        if (format || url.searchParams.has('download')) {
          return await exportPhoto(response, order.merged, format || 'png', order.cloudPhotoId);
        }
        return mediaUrl(response, url.searchParams.has('thumb') && order.thumbnail ? order.thumbnail : order.merged);
      }
      if (route === 'share-data' || route === 'share-media') {
        const order = state.orders.find((item) => item.shareToken && item.shareToken === id);
        check(order?.status === 'review', 410, 'Phiên chụp đã kết thúc. Liên kết tải ảnh đã hết hạn.');
        const files = order.merged ? [order.merged] : order.rawPhotos;
        if (route === 'share-media') {
          const file = files[Number(index)];
          if (url.searchParams.has('download') || url.searchParams.has('format')) {
            return await exportPhoto(response, file, url.searchParams.get('format') || 'png');
          }
          return mediaUrl(response, file);
        }
        return send(response, files.map((_, position) => '/__booth/share-media/' + id + '/' + position));
      }
      check(false, 404, 'Không tìm thấy.');
    } catch (error) {
      if (error.status && request.method === 'POST') hosted?.complete(state);
      if (!error.status) console.error('Photo Booth preview:', error.message);
      send(response, { error: error.status ? error.message : 'Không thể hoàn tất thao tác. Vui lòng thử lại.' }, error.status || 500);
    }
  };
}

module.exports = { backupEmployeeState, createPreviewApi, readJson, retireEmployeeAccess };
