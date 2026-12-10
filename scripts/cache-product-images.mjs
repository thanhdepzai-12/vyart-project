import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
try {
  process.loadEnvFile('.env.local');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const api = new URL(
  (process.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, '') +
    '/products',
);
const manifestPath = 'src/data/product-images.json';
await mkdir('src/data', { recursive: true });
await mkdir('public/Images/products', { recursive: true });
let manifest = {};
try {
  manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const sources = new Set();
for (const type of ['products', 'accessories']) {
  let page = 1;
  let lastPage = 1;
  do {
    api.search = new URLSearchParams({ type, page, per_page: 100 });
    const response = await fetch(api, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      throw new Error(`Could not read ${type} from the catalog (HTTP ${response.status}).`);
    const { data, meta } = await response.json();
    for (const product of data) {
      for (const src of [product.img, ...(product.images || []).map((image) => image.url)]) {
        if (typeof src === 'string' && /^https?:\/\//i.test(src.trim())) sources.add(src.trim());
      }
    }
    lastPage = meta?.last_page ?? 1;
  } while (++page <= lastPage);
}

const queue = [...sources];
const failures = [];
let downloaded = 0;
function extension(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP')
    return 'webp';
  if (/^GIF8[79]a$/.test(bytes.subarray(0, 6).toString())) return 'gif';
  if (
    bytes.subarray(4, 8).toString() === 'ftyp' &&
    /avif|avis/.test(bytes.subarray(8, 32).toString())
  )
    return 'avif';
  throw new Error('Response is not a supported image.');
}
async function cache(src) {
  if (manifest[src]) {
    try {
      extension(await readFile(`public${manifest[src]}`));
      downloaded++;
      console.log(`Cached: ${downloaded}/${sources.size}`);
      return;
    } catch {
      /* Fetch again if missing or invalid. */
    }
  }
  const hash = createHash('sha256').update(src).digest('hex').slice(0, 20);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(src, { signal: AbortSignal.timeout(18000) });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/'))
        throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      const ext = extension(bytes);
      const path = `/Images/products/${hash}.${ext}`;
      await writeFile(`public${path}`, bytes);
      manifest[src] = path;
      downloaded++;
      console.log(`Saved: ${downloaded}/${sources.size} (${bytes.length} bytes)`);
      return;
    } catch (error) {
      console.log(`Retry ${attempt}/3 for image ${hash}: ${error.message}`);
      if (attempt === 3) failures.push(hash);
    }
  }
}
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) await cache(queue.shift());
  }),
);
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`Product images available locally: ${downloaded}/${sources.size}.`);
if (failures.length) {
  console.error(`Could not cache ${failures.length} images.`);
  process.exitCode = 1;
}
