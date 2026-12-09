const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const LOCAL_HOST = '127.0.0.1';
const MIME_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

function createLanServer({ store }) {
  let server;
  let boundPort;

  function assetPath(requestUrl) {
    const route = new URL(requestUrl, `http://${LOCAL_HOST}`).pathname;
    if (!route.startsWith('/asset/')) return null;

    const [scope, ...segments] = route.slice('/asset/'.length).split('/').map(decodeURIComponent);
    const roots = {
      'web-frames': store.webFramesDir,
      'custom-frames': store.getConfig().customFramesDir,
      branding: store.brandingDir,
    };
    if (!Object.hasOwn(roots, scope) || !segments.length) return null;
    const root = path.resolve(roots[scope]);
    const file = path.resolve(root, ...segments);
    return file.startsWith(root + path.sep) ? file : null;
  }

  async function serveAsset(req, res) {
    let file;
    let stats;
    try {
      file = assetPath(req.url || '/');
      stats = file && await fs.promises.stat(file);
    } catch {
      res.writeHead(404).end();
      return;
    }
    if (!stats?.isFile() || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end();
      return;
    }

    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stats.size,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') {
      res.end();
    } else {
      fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
    }
  }

  function start(preferredPort = 47890) {
    return new Promise((resolve, reject) => {
      server = http.createServer(serveAsset);
      let port = preferredPort;
      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE' && port !== 0) {
          port = 0;
          server.listen(port, LOCAL_HOST);
        } else {
          reject(error);
        }
      });
      server.on('listening', () => {
        boundPort = server.address().port;
        resolve();
      });
      server.listen(port, LOCAL_HOST);
    });
  }

  function stop() {
    server?.close();
    server = null;
    boundPort = null;
  }

  function buildAssetUrl(scope, ...segments) {
    if (!boundPort) return '';
    const encoded = segments.filter(Boolean).map(encodeURIComponent).join('/');
    return `http://${LOCAL_HOST}:${boundPort}/asset/${scope}/${encoded}`;
  }

  return { start, stop, buildAssetUrl };
}

module.exports = { createLanServer };
