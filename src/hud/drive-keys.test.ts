import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake, withFakeDom } from '../../test/fake-dom.ts';
import { createDriveKeys, DRIVE_KEYS } from './drive-keys.ts';

const standing = { speedKmh: 0, driftActive: false }, moving = { speedKmh: 90, driftActive: false };

test('the keys stay while the car stands still, however long that takes', () => {
  withFakeDom(() => {
    const keys = createDriveKeys(), shown = fake(keys.element).classes;
    assert.deepEqual(fake(keys.element).byClass('key-chip').map((chip) => chip.textContent), ['WASD', 'Space', 'Shift']);
    for (let second = 0; second < 60; second++) keys.step(standing, 1);
    assert.equal(shown.has('on'), true);
  });
});

test('the keys leave after some seconds of driving and stay away in the next race', () => {
  withFakeDom(() => {
    const keys = createDriveKeys(), shown = fake(keys.element).classes;
    keys.step(moving, DRIVE_KEYS.seconds - 1);
    assert.equal(shown.has('on'), true);
    keys.step(moving, 1);
    assert.equal(shown.has('on'), false);
    keys.step(standing, 1);
    assert.equal(shown.has('on'), false);
  });
});

test('the first drift takes the place of the keys for good', () => {
  withFakeDom(() => {
    const keys = createDriveKeys(), shown = fake(keys.element).classes;
    keys.step({ ...moving, driftActive: true }, 0.1);
    keys.step(moving, 0.1);
    assert.equal(shown.has('on'), false);
  });
});

test('the keys make room for the wrong way line and come back after it', () => {
  withFakeDom(() => {
    const keys = createDriveKeys(), shown = fake(keys.element).classes;
    keys.step({ ...moving, wrongWay: true }, 0.1);
    assert.equal(shown.has('on'), false);
    keys.step(moving, 0.1);
    assert.equal(shown.has('on'), true);
  });
});

test('a calm drive shows only the keys that drive', () => {
  withFakeDom(() => {
    const keys = createDriveKeys({ scored: false, nitro: false });
    assert.deepEqual(fake(keys.element).byClass('key-chip').map((chip) => chip.textContent), ['WASD']);
  });
});
