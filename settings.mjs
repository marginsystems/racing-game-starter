import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PLACES = [
  [/<title>[^<]*<\/title>/, ({ name }) => `<title>${escapeHtml(name)}</title>`],
  [/<meta name="description" content="[^"]*"\s*\/?>/, ({ tagline }) => `<meta name="description" content="${escapeHtml(tagline)}" />`],
  [/<script type="application\/json" id="game-settings">[^<]*<\/script>/, (settings) => `<script type="application/json" id="game-settings">${JSON.stringify(settings).replace(/</g, '\\u003c')}</script>`],
];

export function applySettings(page, settings) {
  return PLACES.reduce((html, [place, write]) => {
    if (!place.test(html)) throw new Error(`The page has no place for the game settings: ${place.source}`);
    return html.replace(place, () => write(settings));
  }, page);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = new URL('./dist/index.html', import.meta.url);
  const settings = JSON.parse(await readFile(new URL('./game.json', import.meta.url), 'utf8'));
  await writeFile(page, applySettings(await readFile(page, 'utf8'), settings));
  console.log(`dist/index.html is now "${settings.name}"`);
}
