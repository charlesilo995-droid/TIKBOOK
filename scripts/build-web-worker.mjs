import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/app.js': 'app.js',
  '/styles.css': 'styles.css',
  '/sw.js': 'sw.js',
  '/manifest.webmanifest': 'manifest.webmanifest',
  '/tikbook-icon.svg': 'tikbook-icon.svg'
};

const types = {
  '/': 'text/html; charset=utf-8',
  '/index.html': 'text/html; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/styles.css': 'text/css; charset=utf-8',
  '/sw.js': 'text/javascript; charset=utf-8',
  '/manifest.webmanifest': 'application/manifest+json',
  '/tikbook-icon.svg': 'image/svg+xml'
};

const files = {};
for (const [url, filename] of Object.entries(assets)) {
  files[url] = await readFile(path.join(root, filename), 'utf8');
}

const output = `const files = ${JSON.stringify(files, null, 2)};

const types = ${JSON.stringify(types, null, 2)};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const key = url.pathname === '/' ? '/' : url.pathname;
    const body = files[key];

    if (body === undefined) {
      return new Response('Not found', { status: 404 });
    }

    return new Response(body, {
      headers: {
        'content-type': types[key] || 'text/plain; charset=utf-8',
        'cache-control': 'no-cache',
        'service-worker-allowed': '/',
        'x-content-type-options': 'nosniff'
      }
    });
  }
};
`;

await writeFile(path.join(root, 'web-worker.js'), output, 'utf8');
process.stdout.write('Updated web-worker.js from the current frontend source files.\n');
