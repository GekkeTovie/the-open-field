// Local server for development and end-to-end tests.
// Mimics Vercel: static files from site/ plus /api/* handlers.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const siteDir = path.join(root, 'site');
const port = Number(process.env.PORT || 3000);
const routes = {
  '/api/upload': () => import('../api/upload.js'),
  '/api/benchmark': () => import('../api/benchmark.js'),
  '/api/dataset.js': () => import('../api/dataset.js'),
  '/api/uploads': () => import('../api/uploads.js'),
};
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.csv': 'text/csv; charset=utf-8',
};

function toNodeRequest(req) {
  const url = `http://${req.headers.host || 'localhost'}` + req.url;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  if (req.method === 'GET' || req.method === 'HEAD') return new Request(url, { method: req.method, headers });
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(new Request(url, { method: req.method, headers, body: Buffer.concat(chunks) })));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const loader = routes[pathname];
    if (loader) {
      const mod = await loader();
      const handler = mod[req.method] || mod.default;
      if (!handler) { res.writeHead(405); res.end('Method not allowed'); return; }
      const request = await toNodeRequest(req);
      const response = await handler(request);
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let rel = pathname === '/' ? '/index.html' : pathname;
    if (rel === '/benchmark.json') { res.writeHead(302, { location: '/api/benchmark?download=1' }); res.end(); return; }
    const file = path.join(siteDir, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(siteDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return;
    }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'content-type': 'text/plain' }); res.end('Server error');
  }
});

server.listen(port, '0.0.0.0', () => console.log(`The Open Field dev server on http://localhost:${port}`));
