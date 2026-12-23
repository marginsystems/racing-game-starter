import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const [, , folder = '.'] = process.argv;
const page = await readFile(`${folder}/dist/index.html`, 'utf8');
const { name, tagline } = JSON.parse(await readFile(`${folder}/game.json`, 'utf8'));
const plain = (text) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
const tag = (property) => plain(new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`).exec(page)?.[1] ?? '');

assert.equal(tag('og:title'), name);
assert.equal(tag('og:description'), tagline);
assert.equal(tag('og:type'), 'website');
assert.equal(tag('twitter:card'), 'summary_large_image');
const cover = /<div id="cover"[^>]*><img src="([^"]*)"/.exec(page)?.[1];
assert.equal(cover, tag('og:image'));
assert.equal(plain(/<h1 class="title"[^>]*>([^<]*)<\/h1>/.exec(page)?.[1] ?? ''), name.toUpperCase());
const picture = new URL(tag('og:image'), 'http://game/').pathname;
const { size } = await stat(`${folder}/dist${picture}`);
assert.ok(size > 10_000 && size <= 200_000, `${picture} is ${size} bytes`);
console.log(`The page opens with and shares ${picture}, ${size} bytes`);
