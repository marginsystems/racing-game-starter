import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR_LOOK } from './car-model.ts';
import { headlightBeamTexture, POOL_START, poolStart } from './textures.ts';

const POOL = CAR_LOOK.beamSize[1], ROWS = 256;

test("the headlights' light on the road starts from nothing and no row jumps", () => {
  assert.equal(poolStart(0, POOL), 0);
  assert.ok(poolStart(POOL / ROWS, POOL) < 0.001);
  for (let row = 0; row < ROWS; row++) {
    const step = poolStart((row + 1) / ROWS * POOL, POOL) - poolStart(row / ROWS * POOL, POOL);
    assert.ok(step >= 0 && step < 0.05, `row ${row}: ${step}`);
  }
});

test('beyond its first metre the pool is as bright as its ramp and as long as before', () => {
  assert.equal(POOL_START.softMetres, 1);
  for (let metres = 1; metres <= POOL; metres += 0.25) assert.equal(poolStart(metres, POOL), Math.min(1, metres / (POOL * 0.14)));
});

test('each lamp lights the pool down to its edge, not only to its own centre', () => {
  const lit: number[] = [];
  let down = 0;
  const gradient = { addColorStop: () => {} };
  const pen = {
    save: () => {}, restore: () => { down = 0; }, scale: () => {}, translate: (_x: number, y: number) => { down = y; },
    createRadialGradient: () => gradient, createLinearGradient: () => gradient,
    fillRect: (_x: number, y: number, _width: number, tall: number) => { if (down > 0) lit.push(down + y + tall); },
  };
  Object.defineProperty(globalThis, 'document', { value: { createElement: () => ({ getContext: () => pen }) }, configurable: true });
  headlightBeamTexture(POOL);
  Reflect.deleteProperty(globalThis, 'document');
  assert.equal(lit.length, 2);
  assert.ok(lit.every((edge) => edge >= ROWS), lit.join(' '));
});
