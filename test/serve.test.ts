import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { request, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib';
import { gameServer, withOwnAddress } from '../serve.mjs';

const readsEveryFile = (process.getuid?.() ?? 0) === 0;
const script = 'const lap = 1;\n'.repeat(400);
const song = Buffer.from(Array.from({ length: 1000 }, (_, index) => index % 251));
const light = gzipSync(script);
let folder = '';
let server: Awaited<ReturnType<typeof gameServer>>;

const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const sent = request({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, path, headers, method }, (answer) => {
      const parts: Buffer[] = [];
      answer.on('data', (part: Buffer) => parts.push(part));
      answer.on('end', () => resolve({ status: answer.statusCode ?? 0, headers: answer.headers, body: Buffer.concat(parts) }));
    });
    sent.on('error', reject);
    sent.end();
  });

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'game-'));
  await mkdir(join(folder, 'dist', 'assets'), { recursive: true });
  await writeFile(join(folder, 'secret.txt'), 'secret');
  await writeFile(join(folder, 'dist', 'index.html'), '<title>Game</title>');
  await writeFile(join(folder, 'dist', 'assets', 'main-1a2b.js'), script);
  await writeFile(join(folder, 'dist', 'shared.html'), '<title>Game</title><meta property="og:image" content="share.jpg" />');
  await writeFile(join(folder, 'dist', 'song.ogg'), song);
  await writeFile(join(folder, 'dist', 'car.glb'), song);
  await writeFile(join(folder, 'dist', 'empty.bin'), '');
  await writeFile(join(folder, 'dist', 'light.bin'), light);
  await symlink(join(folder, 'secret.txt'), join(folder, 'dist', 'link.txt'));
  server = await gameServer(join(folder, 'dist'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
});

after(async () => {
  server.closeAllConnections();
  server.close();
  await rm(folder, { recursive: true, force: true });
});

test('the page, its script and its models have the right types and cache rules', async () => {
  const page = await get('/?mute=1');
  assert.equal(page.status, 200);
  assert.equal(page.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(page.headers['cache-control'], 'no-cache');
  assert.equal(page.body.toString(), '<title>Game</title>');
  const main = await get('/assets/main-1a2b.js');
  assert.equal(main.headers['content-type'], 'text/javascript; charset=utf-8');
  assert.match(main.headers['cache-control'] ?? '', /immutable/);
  assert.equal(main.body.toString(), script);
  assert.equal((await get('/car.glb')).headers['content-type'], 'model/gltf-binary');
  assert.equal((await get('/empty.bin')).body.length, 0);
});

test('the share picture gets the address the page was asked at', async () => {
  const page = (address: string): string => `<title>Game</title><meta property="og:image" content="${address}" />`;
  for (const own of ['share.jpg', './share.jpg', '/share.jpg']) {
    assert.equal(withOwnAddress(page(own), { host: '127.0.0.1:4000', 'x-forwarded-host': 'night-race.example.app', 'x-forwarded-proto': 'https' }), page('https://night-race.example.app/share.jpg'));
  }
  assert.equal(withOwnAddress(page('share.jpg'), { host: 'localhost:4173' }), page('http://localhost:4173/share.jpg'));
  assert.equal(withOwnAddress(page('share.jpg'), { host: 'night-race.example.app' }), page('https://night-race.example.app/share.jpg'));
  for (const host of ['a"><script>', 'a/b', '', 'a b', '999.1.1.1', '1.2.3.256', 'a.example.app:99999']) assert.equal(withOwnAddress(page('share.jpg'), { host }), page('share.jpg'));
  for (const other of ['https://cdn.example.com/a.jpg', '//cdn.example.com/a.jpg', 'data:image/png,']) assert.equal(withOwnAddress(page(other), { host: 'a.example.app' }), page(other));
  assert.equal(withOwnAddress(page('share/red.jpg'), { host: 'example.app' }, '/games/rain/index.html'), page('https://example.app/games/rain/share/red.jpg'));
  assert.equal(withOwnAddress(page('share/red.jpg'), { host: 'example.app' }, '//elsewhere.example.com/'), page('https://example.app//elsewhere.example.com/share/red.jpg'));
  const served = await get('/shared.html', { 'x-forwarded-host': 'night-race.example.app', 'x-forwarded-proto': 'https', 'accept-encoding': 'br' });
  assert.equal(brotliDecompressSync(served.body).toString(), page('https://night-race.example.app/share.jpg'));
});

test('a page kept for one address is not reused for another', async () => {
  const at = (host: string, tag = '') => get('/shared.html', { 'x-forwarded-host': host, 'x-forwarded-proto': 'https', ...(tag ? { 'if-none-match': tag } : {}) });
  const first = await at('one.example.app');
  assert.match(first.headers.vary ?? '', /x-forwarded-host/);
  assert.equal((await at('one.example.app', first.headers.etag)).status, 304);
  const second = await at('two.example.app', first.headers.etag);
  assert.equal(second.status, 200);
  assert.match(second.body.toString(), /https:\/\/two\.example\.app\/share\.jpg/);
});

test('text is compressed for a browser that takes it, and sound is not', async () => {
  const small = await get('/assets/main-1a2b.js', { 'accept-encoding': 'gzip, deflate, br' });
  assert.equal(small.headers['content-encoding'], 'br');
  assert.equal(small.headers.vary, 'accept-encoding');
  assert.ok(small.body.length < script.length / 10);
  assert.equal(brotliDecompressSync(small.body).toString(), script);
  const older = await get('/assets/main-1a2b.js', { 'accept-encoding': 'gzip, br;q=0' });
  assert.equal(older.headers['content-encoding'], 'gzip');
  assert.equal(gunzipSync(older.body).toString(), script);
  assert.equal((await get('/song.ogg', { 'accept-encoding': 'br' })).headers['content-encoding'], undefined);
});

test('a model is compressed too, and unpacks to the same bytes', async () => {
  const packed = await get('/car.glb', { 'accept-encoding': 'br' });
  assert.equal(packed.headers['content-encoding'], 'br');
  assert.deepEqual(brotliDecompressSync(packed.body), song);
  assert.deepEqual((await get('/car.glb')).body, song);
});

test('baked light, which is packed on disk, is sent as it is', async () => {
  const sent = await get('/light.bin', { 'accept-encoding': 'gzip, br' });
  assert.equal(sent.headers['content-encoding'], undefined);
  assert.deepEqual(sent.body, light);
});

test('a sound is served in ranges', async () => {
  const middle = await get('/song.ogg', { range: 'bytes=10-19' });
  assert.equal(middle.status, 206);
  assert.equal(middle.headers['content-range'], 'bytes 10-19/1000');
  assert.deepEqual(middle.body, song.subarray(10, 20));
  assert.deepEqual((await get('/song.ogg', { range: 'bytes=990-' })).body, song.subarray(990));
  assert.deepEqual((await get('/song.ogg', { range: 'bytes=-5' })).body, song.subarray(995));
  assert.equal((await get('/song.ogg', { range: 'bytes=2000-' })).status, 416);
  for (const range of ['bytes=5-3', 'bytes=2000-3', 'bytes=-', 'laps=1-2']) assert.equal((await get('/song.ogg', { range })).status, 200, range);
  assert.equal((await get('/song.ogg')).body.length, 1000);
});

test('an unchanged file is not sent again', async () => {
  const first = await get('/song.ogg');
  const again = await get('/song.ogg', { 'if-none-match': first.headers.etag ?? '' });
  assert.equal(again.status, 304);
  assert.equal(again.body.length, 0);
});

test('nothing outside the built game is served', async () => {
  for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/link.txt', '/missing.js', '/assets', '/%00', '/%E0%A4%A']) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test('a file that cannot be read fails alone, and is served once it can be read again', { skip: readsEveryFile && 'this user can read every file' }, async () => {
  const file = join(folder, 'dist', 'assets', 'late.js');
  await writeFile(file, script);
  await chmod(file, 0);
  assert.equal((await get('/assets/late.js', { 'accept-encoding': 'br' })).status, 500);
  assert.equal((await get('/', { 'accept-encoding': 'br' })).status, 200);
  await chmod(file, 0o644);
  const served = await get('/assets/late.js', { 'accept-encoding': 'br' });
  assert.equal(served.status, 200);
  assert.equal(brotliDecompressSync(served.body).toString(), script);
});

test('a download the browser drops does not leave its file open', { skip: !existsSync('/dev/fd') && 'this system does not list open files' }, async () => {
  await writeFile(join(folder, 'dist', 'long.ogg'), Buffer.alloc(30_000_000));
  const open = async () => (await readdir('/dev/fd')).length;
  const before = await open();
  for (let drop = 0; drop < 5; drop++) {
    await new Promise<void>((resolve, reject) => {
      const sent = request({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, path: '/long.ogg', agent: false }, (answer) => {
        answer.once('data', () => { answer.destroy(); resolve(); });
      });
      sent.on('error', reject);
      sent.end();
    });
  }
  let left = await open();
  for (let tries = 0; left > before && tries < 40; tries++) { await wait(50); left = await open(); }
  assert.ok(left <= before, `${left - before} files are still open`);
  assert.equal((await get('/')).status, 200);
});

test('only reading is allowed, and a HEAD request has no body', async () => {
  assert.equal((await get('/', {}, 'POST')).status, 405);
  const head = await get('/song.ogg', {}, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-length'], '1000');
  assert.equal(head.body.length, 0);
});

test('the server needs no package, so whatever Vite bundles is listed under devDependencies', async () => {
  const { scripts, ...listed } = JSON.parse(await readFile('package.json', 'utf8')) as Record<string, Record<string, string>>;
  for (const list of ['dependencies', 'optionalDependencies', 'peerDependencies']) assert.deepEqual(listed[list] ?? {}, {}, list);
  for (const bundled of ['three', '@dimforge/rapier3d-deterministic-compat']) assert.match(listed['devDependencies']?.[bundled] ?? '', /^\d+\.\d+\.\d+$/, bundled);
  assert.deepEqual([scripts?.['start'], scripts?.['prestart'], scripts?.['poststart']], ['node serve.mjs', undefined, undefined]);
  const asked = [...(await readFile('serve.mjs', 'utf8')).matchAll(/\bfrom\s*'([^']+)'|\bimport\s*\(?\s*'([^']+)'/g)].map((found) => found[1] ?? found[2] ?? '');
  assert.ok(asked.length > 5);
  assert.deepEqual(asked.filter((name) => !name.startsWith('node:')), []);
});
