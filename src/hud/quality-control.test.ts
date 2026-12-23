import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake, withFakeDom } from '../../test/fake-dom.ts';
import { createQualityControl, DEFAULT_QUALITY, nextQualityChoice, parseQualityChoice, QUALITY_STORAGE_KEY, qualityLabel, shortQualityLabel } from './quality-control.ts';

const NAMES = ['Ultra', 'High', 'Medium', 'Low', 'Minimum'];

test('with nothing saved the game starts on Auto', () => {
  assert.equal(DEFAULT_QUALITY, 'auto');
  assert.equal(parseQualityChoice(null, NAMES.length), 'auto');
  assert.equal(parseQualityChoice('', NAMES.length), 'auto');
});

test('a saved choice is read back, and anything out of range falls back to the default', () => {
  assert.equal(parseQualityChoice('auto', NAMES.length), 'auto');
  assert.equal(parseQualityChoice('3', NAMES.length), 3);
  assert.equal(parseQualityChoice('9', NAMES.length), DEFAULT_QUALITY);
  assert.equal(parseQualityChoice('-1', NAMES.length), DEFAULT_QUALITY);
  assert.equal(parseQualityChoice('1.5', NAMES.length), DEFAULT_QUALITY);
  assert.equal(parseQualityChoice('high', NAMES.length), DEFAULT_QUALITY);
});

test('cycling walks every tier from the top, then Auto, then the top again', () => {
  const seen: string[] = [];
  let choice = parseQualityChoice('0', NAMES.length);
  for (let i = 0; i < NAMES.length + 2; i++) {
    seen.push(qualityLabel(choice, NAMES));
    choice = nextQualityChoice(choice, NAMES.length);
  }
  assert.deepEqual(seen, ['Ultra', 'High', 'Medium', 'Low', 'Minimum', 'Auto', 'Ultra']);
});

test('the settings row uses short names so six choices fit one line', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((level) => shortQualityLabel(level, NAMES)), ['Ultra', 'High', 'Med', 'Low', 'Min']);
  assert.equal(shortQualityLabel('auto', NAMES), 'Auto');
});

test('a quality the game had to use can still be picked by hand and is then remembered', () => {
  withFakeDom(() => {
    const kept = new Map<string, string>(), told: unknown[] = [];
    const storage: Storage = { length: 0, clear: () => kept.clear(), key: () => null, getItem: (key) => kept.get(key) ?? null, removeItem: (key) => { kept.delete(key); }, setItem: (key, value) => { kept.set(key, value); } };
    const control = createQualityControl(storage, NAMES), minimum = fake(control.element).byClass('segment').at(-1);
    control.onChange((choice) => told.push(choice));
    control.force(4);
    assert.equal(control.choice, 4);
    assert.equal(kept.size, 0);
    minimum?.fire('click');
    minimum?.fire('click');
    assert.deepEqual(told, [4]);
    assert.equal(kept.get(QUALITY_STORAGE_KEY), '4');
  });
});
