import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOUCH_BUTTONS, touchButtons } from './touch-controls.ts';

test('touch buttons drive the car through the keyboard codes', () => {
  const codes = TOUCH_BUTTONS.map((button) => button.code);
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'Escape', 'KeyR', 'KeyV']) assert.ok(codes.includes(code), code);
  assert.equal(new Set(codes).size, codes.length);
});

test('steering, throttle and brake are held, menu actions are tapped', () => {
  for (const button of TOUCH_BUTTONS) {
    const held = button.cluster === 'steer' || button.cluster === 'drive';
    assert.equal(button.action, held ? 'hold' : 'tap', button.label);
  }
});

test('a calm drive has no drift button, and a nitro button only with a nitro', () => {
  const labels = (scored: boolean, nitro: boolean): string[] => touchButtons({ scored, nitro }).filter((button) => button.cluster === 'drive').map((button) => button.label);
  assert.deepEqual(labels(true, true), ['Nitro', 'Drift', 'Brake', 'Gas']);
  assert.deepEqual(labels(false, false), ['Brake', 'Gas']);
  assert.deepEqual(labels(false, true), ['Nitro', 'Brake', 'Gas']);
});
