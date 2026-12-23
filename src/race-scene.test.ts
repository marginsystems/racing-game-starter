import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paintedWhenLoaded } from './race-scene.ts';

test('a paint picked while the cockpit loads is the paint the cockpit gets', async () => {
  const worn: string[] = [];
  let picked = 'red', arrive = (): void => undefined;
  const loading = new Promise<{ setPaint(id: string): void }>((resolve) => { arrive = () => resolve({ setPaint: (id) => { worn.push(id); } }); });
  const painted = paintedWhenLoaded(loading, () => picked);
  picked = 'blue';
  arrive();
  await painted;
  assert.deepEqual(worn, ['blue']);
});
