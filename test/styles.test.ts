import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const folder = new URL('../src/styles/', import.meta.url);

function settingsIn(css: string): string[] {
  return [...css.replace(/@import[^;]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors = '', body = '']) => {
    const properties = body.split(';').map((line) => line.split(':')[0]?.trim() ?? '').filter((name) => name !== '');
    return selectors.split(/,(?![^(]*\))/).flatMap((selector) => properties.map((property) => `${selector.trim().replace(/\s+/g, ' ')} { ${property} }`));
  });
}

function setAgain(whole: string, parts: readonly string[]): string[] {
  const later = new Set(settingsIn(whole));
  return parts.flatMap(settingsIn).filter((setting) => later.has(setting));
}

test('hud.css does not set again what one of its imported files sets for the same selector', async () => {
  const whole = await readFile(new URL('hud.css', folder), 'utf8');
  const names = [...whole.matchAll(/@import '\.\/([^']+)'/g)].map(([, name = '']) => name);
  assert.ok(names.includes('menu.css'));
  assert.deepEqual(setAgain(whole, await Promise.all(names.map((name) => readFile(new URL(name, folder), 'utf8')))), []);
});

test('a setting for one screen size that comes back without it is found', () => {
  const part = '.menu, .shade { color: red } @media (max-aspect-ratio: 1 / 1) { .menu { right: 0 } .shade { background: black; opacity: 1 } }';
  assert.deepEqual(setAgain("@import './menu.css'; .shade { background: white; width: 1px }", [part]), ['.shade { background }']);
  assert.deepEqual(setAgain('.shade:is(.a, .b) { background: white }', [part]), []);
});

test('the keys at the start of a race stand below the lit start sign, which ends at 13% of the height', async () => {
  const drive = await readFile(new URL('drive.css', folder), 'utf8');
  const [, place = ''] = /^\.drive-keys \{([^}]*)\}/m.exec(drive) ?? [];
  assert.match(place, /position: absolute/);
  const top = Number(/top: (\d+)%/.exec(place)?.[1]);
  assert.ok(top > 13 && top < 25, `${top}`);
});
