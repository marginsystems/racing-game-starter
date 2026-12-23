import assert from 'node:assert/strict';
import { test } from 'node:test';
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
