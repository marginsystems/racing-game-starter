import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gateBarAt } from './track-mesh.ts';

const LAP = 3000;

test('the bars before a drift gate cross the start line when the gate stands just after it', () => {
  assert.ok(gateBarAt(500, 500, LAP) && gateBarAt(500, 488, LAP));
  assert.ok(gateBarAt(20, 8, LAP));
  assert.ok(gateBarAt(20, LAP - 4, LAP) && gateBarAt(20, LAP - 28, LAP));
});

test('there are no bars after a gate, between two bars or far ahead of it', () => {
  assert.equal(gateBarAt(500, 501, LAP), false);
  assert.equal(gateBarAt(500, 494, LAP), false);
  assert.equal(gateBarAt(500, 430, LAP), false);
  assert.equal(gateBarAt(20, LAP - 45, LAP), false);
});
