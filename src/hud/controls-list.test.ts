import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake, withFakeDom } from '../../test/fake-dom.ts';
import { controlLines, drawControls, lobbyHints, raceHints } from './controls-list.ts';

const race = { scored: true, nitro: true }, calm = { scored: false, nitro: false };
const actions = (lines: readonly { readonly action: string }[]): string[] => lines.map((line) => line.action);

test('the lobby shows the few keys that matter and settings lists the rest', () => {
  assert.ok(lobbyHints(race).length <= 6);
  const all = controlLines(race).flatMap((entry) => entry.keys);
  for (const key of ['W', 'S', 'A', 'D', 'Space', 'Shift', 'R', 'H', 'Esc', 'P', 'V', 'T', 'G', 'Q', 'E', 'M', 'C', 'Mouse', 'Right click']) assert.ok(all.includes(key), key);
});

test('no key is listed for two actions', () => {
  const keys = controlLines(race).flatMap((entry) => entry.keys);
  assert.equal(new Set(keys).size, keys.length);
});

test('each line draws its keys as chips', () => {
  withFakeDom(() => {
    const list = fake(drawControls('keys', lobbyHints(race)));
    assert.equal(list.children.length, lobbyHints(race).length);
    assert.deepEqual(list.byClass('key-chip').map((chip) => chip.textContent), ['WASD', 'Space', 'Shift', 'M', 'V', 'Esc']);
  });
});

test('a calm drive names no drift and no nitro, and a nitro in game.json brings its key back', () => {
  assert.deepEqual(actions(raceHints(calm)), ['Drive']);
  assert.deepEqual(actions(lobbyHints(calm)), ['Drive', 'Mute', 'Camera', 'Pause']);
  assert.deepEqual(actions(raceHints({ scored: false, nitro: true })), ['Drive', 'Nitro']);
  assert.equal(actions(controlLines(calm)).includes('Nitro'), false);
  assert.ok(actions(controlLines(calm)).includes('Handbrake'));
  assert.deepEqual(actions(raceHints(race)), ['Drive', 'Drift', 'Nitro']);
});
