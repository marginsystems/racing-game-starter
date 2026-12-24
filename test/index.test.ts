import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { applySettings } from '../settings.mjs';
import { PICTURE_STORAGE_KEY } from '../src/hud/cover.ts';
import { VENUE_STORAGE_KEY } from '../src/world/venue.ts';

const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const settings = { name: 'Neon Drift', tagline: 'One city, one lap', paint: '#19c3d6' };

interface Visit {
  readonly search?: string;
  readonly kept?: Readonly<Record<string, string>>;
  readonly start?: { readonly track?: string; readonly sky?: string; readonly rain?: boolean };
  readonly html?: (written: string) => string;
}

async function firstPicture({ search = '', kept = {}, start = {}, html = (written) => written }: Visit): Promise<{ src: string; place: string | undefined; waiting: string; settled: string; hidden: readonly boolean[] }> {
  const written = html(applySettings(page, { ...settings, ...start }));
  const [, attributes = '', src = ''] = /<div id="cover"([^>]*)><img src="([^"]*)"/.exec(written) ?? [];
  const dataset: Record<string, string> = Object.fromEntries([...attributes.matchAll(/data-(\w+)="([^"]*)"/g)].map(([, name = '', value = '']) => [name, value]));
  const picture = { src, className: '', decode: async () => undefined }, cover = { dataset, hidden: /\shidden(?=[\s=]|$)/.test(attributes), firstElementChild: picture }, before = cover.hidden;
  const localStorage = { getItem: (name: string) => { if ('blocked' in kept) throw new Error('blocked'); return kept[name] ?? null; } };
  runInNewContext(/<script id="cover-choice">([\s\S]*?)<\/script>/.exec(written)?.[1] ?? 'throw new Error("no script")', {
    document: { getElementById: () => cover }, location: { search }, localStorage, URLSearchParams,
  });
  const waiting = picture.className;
  await new Promise((done) => setImmediate(done));
  return { src: picture.src, place: dataset['place'], waiting, settled: picture.className, hidden: [before, cover.hidden] };
}

test('a first visit sees the picture of game.json, which fades in once it can be drawn', async () => {
  assert.deepEqual(await firstPicture({}), { src: 'share/city-teal.jpg', place: 'city', waiting: 'waiting', settled: '', hidden: [true, false] });
  assert.equal((await firstPicture({ start: { sky: 'sunset' } })).src, 'share/sunset-teal.jpg');
});

test('nothing of the first screen is drawn before the picture is chosen', () => {
  const written = applySettings(page, { ...settings, track: 'mirage' });
  for (const html of [page, written]) assert.match(html, /<div id="cover"[^>]* hidden>/);
});

test('the address picks the course, then the last visit, then game.json', async () => {
  const kept = { [VENUE_STORAGE_KEY]: 'city' };
  assert.deepEqual((await firstPicture({ search: '?track=mirage', kept })).src, 'share/mirage-teal.jpg');
  assert.deepEqual((await firstPicture({ kept, start: { track: 'mirage', sky: 'sunset' } })).src, 'share/sunset-teal.jpg');
  assert.deepEqual((await firstPicture({ search: '?track=moon', kept: { [VENUE_STORAGE_KEY]: 'toString' }, start: { track: 'mirage' } })).src, 'share/mirage-teal.jpg');
  assert.equal((await firstPicture({ search: '?track=mirage' })).place, 'mirage');
});

test('a visitor who comes back to the city of a dry game sees a dry road', async () => {
  const start = { track: 'mirage', rain: false }, kept = { [VENUE_STORAGE_KEY]: 'city' };
  const { src, place } = await firstPicture({ kept, start });
  assert.deepEqual([src, place], ['share/city-dry-teal.jpg', 'city-dry']);
  assert.equal((await firstPicture({ kept, start: { ...start, sky: 'sunset' } })).src, 'share/sunset-dry-teal.jpg');
  assert.equal((await firstPicture({ start })).src, 'share/mirage-teal.jpg');
});

test('a colour picked on the last visit is shown again, and an unknown one is not', async () => {
  assert.equal((await firstPicture({ kept: { [PICTURE_STORAGE_KEY]: 'red' } })).src, 'share/city-red.jpg');
  for (const picture of ['', 'plaid', '../x']) assert.equal((await firstPicture({ kept: { [PICTURE_STORAGE_KEY]: picture } })).src, 'share/city-teal.jpg', picture);
});

test('a browser that keeps nothing still gets the first picture', async () => {
  const { src, hidden } = await firstPicture({ kept: { blocked: 'yes' } });
  assert.deepEqual([src, hidden], ['share/city-teal.jpg', [true, false]]);
});

test('a picture of your own is never switched', async () => {
  const own = (written: string): string => written.replace(/<div id="cover"[^>]*><img[^>]*>/, '<div id="cover"><img src="mine.jpg" alt="" />');
  assert.deepEqual(await firstPicture({ html: own, search: '?track=mirage', kept: { [PICTURE_STORAGE_KEY]: 'red' } }), { src: 'mine.jpg', place: undefined, waiting: 'waiting', settled: '', hidden: [false, false] });
});
