import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_ROOT = fileURLToPath(new URL('./', import.meta.url));
const THREE_BUILD_DIR = resolve(APP_ROOT, 'node_modules/three/build');
const THREE_ADDONS_DIR = resolve(APP_ROOT, 'node_modules/three/examples/jsm');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function safeResolve(baseDir, relPath) {
  const clean = relPath.replace(/^\/+/, '');
  const full = resolve(baseDir, clean);
  const baseWithSep = baseDir.endsWith(sep) ? baseDir : baseDir + sep;
  if (full !== baseDir && !full.startsWith(baseWithSep)) {
    return null;
  }
  return full;
}

export async function serve(port = Number(process.env.PORT) || 8820) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);

      let filePath = null;
      let cacheControl = 'no-cache';

      if (pathname.startsWith('/vendor/three/')) {
        filePath = safeResolve(THREE_BUILD_DIR, pathname.slice('/vendor/three/'.length));
        cacheControl = 'public, max-age=86400';
      } else if (pathname.startsWith('/vendor/three-addons/')) {
        filePath = safeResolve(THREE_ADDONS_DIR, pathname.slice('/vendor/three-addons/'.length));
        cacheControl = 'public, max-age=86400';
      } else {
        const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
        filePath = safeResolve(APP_ROOT, rel);
        if (pathname.startsWith('/assets/')) {
          cacheControl = 'public, max-age=86400';
        }
      }

      if (!filePath) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }

      const info = await stat(filePath).catch(() => null);
      if (!info || !info.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }

      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': info.size,
        'Cache-Control': cacheControl,
      });
      createReadStream(filePath).pipe(res);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Server error: ${err.message}`);
    }
  });

  await new Promise((resolveReady, rejectReady) => {
    server.once('error', rejectReady);
    server.listen(port, '127.0.0.1', resolveReady);
  });

  console.log(`[booster-pack-kit] Listening on http://127.0.0.1:${port}/`);
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const portArg = process.argv[2] ? Number(process.argv[2]) : Number(process.env.PORT) || 8820;
  serve(portArg);
}
