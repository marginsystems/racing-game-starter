import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_QUALITY, nextQualityChoice, parseQualityChoice, qualityLabel, shortQualityLabel } from './quality-control.ts';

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
