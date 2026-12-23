import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { LoadingManager } from 'three';
import { loadBytes, watchLoads } from './load-bytes.ts';

test('the page counts as busy until every file has arrived, also when one is missing', async (context) => {
  const manager = new LoadingManager(), loads = watchLoads(manager);
  context.mock.method(globalThis, 'fetch', async (url: string) => new Response(new Uint8Array([1, 2]), { status: url === 'gone.bin' ? 404 : 200 }));
  assert.equal(loads.busy, false);
  const found = loadBytes('here.bin', manager), missing = loadBytes('gone.bin', manager);
  assert.equal(loads.busy, true);
  assert.equal((await found).byteLength, 2);
  await assert.rejects(missing, /gone\.bin/);
  assert.equal(loads.busy, false);
});

test('a packed file comes back unpacked, and any other file as it is', async (context) => {
  const whole = Uint8Array.from({ length: 5000 }, (_, i) => i % 251), files: Record<string, Uint8Array<ArrayBuffer>> = { packed: Uint8Array.from(gzipSync(whole)), plain: whole, short: Uint8Array.of(0x1f), empty: new Uint8Array(0) };
  context.mock.method(globalThis, 'fetch', async (url: string) => new Response(files[url] ?? null));
  assert.ok((files['packed']?.length ?? Infinity) < whole.length / 5);
  for (const [name, bytes] of Object.entries({ packed: whole, plain: whole, short: Uint8Array.of(0x1f), empty: new Uint8Array(0) })) {
    assert.deepEqual(new Uint8Array(await loadBytes(name, new LoadingManager())), bytes, name);
  }
});

test('a packed file that was cut off is an error, and the page does not stay busy', async (context) => {
  const manager = new LoadingManager(), loads = watchLoads(manager), cut = Uint8Array.from(gzipSync(new Uint8Array(5000))).slice(0, 20);
  context.mock.method(globalThis, 'fetch', async () => new Response(cut));
  await assert.rejects(loadBytes('cut.bin', manager));
  assert.equal(loads.busy, false);
});
