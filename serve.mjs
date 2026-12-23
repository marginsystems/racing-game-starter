import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.ktx2': 'image/ktx2',
  '.hdr': 'image/vnd.radiance',
  '.glb': 'model/gltf-binary',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};
const PACKED = new Set(['.html', '.js', '.css', '.json', '.txt', '.svg', '.wasm', '.bin', '.glb', '.hdr']);
const brotli = promisify(brotliCompress);
const packers = {
  br: (body) => brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }),
  gzip: promisify(gzip),
};

export function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (match[1] === '' && match[2] === '')) return null;
  if (match[1] !== '' && match[2] !== '' && Number(match[1]) > Number(match[2])) return null;
  const start = match[1] === '' ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const end = match[1] === '' || match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  return start > end || start >= size ? 'outside' : { start, end };
}

export function encodingFor(header, extension) {
  if (!PACKED.has(extension)) return null;
  const accepted = (header ?? '').split(',').filter((part) => !/;\s*q=0(\.0*)?\s*$/.test(part)).map((part) => part.split(';')[0].trim());
  return ['br', 'gzip'].find((name) => accepted.includes(name)) ?? null;
}

const PLAIN_HOST = /^[a-z0-9.-]+(?::\d+)?$/i;
const THIS_MACHINE = /^(?:localhost|127\.0\.0\.1)(?::|$)/;
const OWN_PICTURE = /(<meta property="og:image" content=")(?![a-z]+:|\/\/)([^"]*)/;

export function withOwnAddress(page, headers, path = '/') {
  const host = headers['x-forwarded-host'] ?? headers.host ?? '';
  const scheme = headers['x-forwarded-proto'] === 'https' || !THIS_MACHINE.test(host) ? 'https' : 'http';
  if (!PLAIN_HOST.test(host) || !URL.canParse(`${scheme}://${host}`)) return page;
  const address = new URL(`${scheme}://${host}`);
  address.pathname = path;
  return page.replace(OWN_PICTURE, (_, before, picture) => `${before}${new URL(picture, address).href}`);
}

async function fileAt(root, url) {
  try {
    const path = decodeURIComponent(new URL(url, 'http://game').pathname);
    const file = await realpath(join(root, path.endsWith('/') ? `${path}index.html` : path));
    const info = await stat(file);
    return file.startsWith(root + sep) && info.isFile() ? { file, info, path } : null;
  } catch {
    return null;
  }
}

export async function gameServer(folder) {
  const root = await realpath(folder);
  const packed = new Map();
  const pack = (key, file, encoding) => {
    if (!packed.has(key)) {
      packed.set(key, readFile(file).then(packers[encoding]).catch((error) => {
        packed.delete(key);
        throw error;
      }));
    }
    return packed.get(key);
  };
  const answer = async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405, { allow: 'GET, HEAD' }).end();
    const found = await fileAt(root, request.url);
    if (!found) return response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    const { file, info, path } = found;
    const extension = extname(file);
    const encoding = encodingFor(request.headers['accept-encoding'], extension);
    const page = extension === '.html' ? withOwnAddress(await readFile(file, 'utf8'), request.headers, path) : null;
    const version = page === null ? `${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}` : createHash('sha256').update(page).digest('base64url').slice(0, 22);
    const headers = {
      'content-type': TYPES[extension] ?? 'application/octet-stream',
      'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      etag: `W/"${version}"`,
      ...(PACKED.has(extension) ? { vary: page === null ? 'accept-encoding' : 'accept-encoding, x-forwarded-host, x-forwarded-proto' } : { 'accept-ranges': 'bytes' }),
    };
    if (request.headers['if-none-match'] === headers.etag) return response.writeHead(304, headers).end();
    if (page !== null) {
      const body = encoding ? await packers[encoding](page) : Buffer.from(page);
      return response.writeHead(200, { ...headers, ...(encoding ? { 'content-encoding': encoding } : {}), 'content-length': body.length }).end(request.method === 'HEAD' ? undefined : body);
    }
    if (encoding) {
      const body = await pack(`${file} ${version} ${encoding}`, file, encoding);
      return response.writeHead(200, { ...headers, 'content-encoding': encoding, 'content-length': body.length }).end(request.method === 'HEAD' ? undefined : body);
    }
    const range = PACKED.has(extension) ? null : byteRange(request.headers.range, info.size);
    if (range === 'outside') return response.writeHead(416, { 'content-range': `bytes */${info.size}` }).end();
    const { start, end } = range ?? { start: 0, end: info.size - 1 };
    response.writeHead(range ? 206 : 200, { ...headers, 'content-length': end - start + 1, ...(range ? { 'content-range': `bytes ${start}-${end}/${info.size}` } : {}) });
    if (request.method === 'HEAD' || info.size === 0) return response.end();
    await pipeline(createReadStream(file, { start, end }), response);
  };
  return createServer((request, response) => {
    answer(request, response).catch(() => {
      if (response.headersSent) return response.destroy();
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end('The file could not be read');
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173);
  const host = process.env.HOST ?? 'localhost';
  (await gameServer(fileURLToPath(new URL('./dist', import.meta.url)))).listen(port, host, () => console.log(`The game is at http://${host}:${port}/`));
}
