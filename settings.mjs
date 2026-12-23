import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const PICTURE_COLOURS = {
  white: '#d8dde3', black: '#15171c', red: '#e8102a', orange: '#ff6a13', yellow: '#ffc400',
  green: '#1fae54', teal: '#19c3d6', blue: '#1f6fe5', purple: '#7a2ff0', pink: '#ff3fa4',
};
export const PICTURE_PLACES = ['city', 'sunset', 'mirage'];

function hueOf(colour) {
  const [red, green, blue] = [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16) / 255);
  const most = Math.max(red, green, blue), spread = most - Math.min(red, green, blue);
  if (most < 0.12 || spread < 0.2 * most) return { grey: most < 0.5 ? 'black' : 'white' };
  const turn = most === red ? (green - blue) / spread : most === green ? 2 + (blue - red) / spread : 4 + (red - green) / spread;
  return { hue: (turn * 60 + 360) % 360 };
}

const turnBetween = (one, other) => Math.min(Math.abs(one - other), 360 - Math.abs(one - other));

export function pictureColour(paint) {
  const { grey, hue } = hueOf(paint);
  if (grey) return grey;
  const colours = Object.entries(PICTURE_COLOURS).map(([name, colour]) => ({ name, hue: hueOf(colour).hue })).filter((colour) => colour.hue !== undefined);
  return colours.reduce((best, next) => (turnBetween(hue, next.hue) < turnBetween(hue, best.hue) ? next : best)).name;
}

export function pictureFor({ paint, track, sky }) {
  const place = track === 'mirage' ? 'mirage' : sky === 'sunset' ? 'sunset' : 'city';
  return `share/${place}-${pictureColour(paint)}.jpg`;
}

const PLACES = [
  [/<title>[^<]*<\/title>/, ({ name }) => `<title>${escapeHtml(name)}</title>`],
  [/<meta name="description" content="[^"]*"\s*\/?>/, ({ tagline }) => `<meta name="description" content="${escapeHtml(tagline)}" />`],
  [/<meta property="og:title" content="[^"]*"\s*\/?>/, ({ name }) => `<meta property="og:title" content="${escapeHtml(name)}" />`],
  [/<meta property="og:description" content="[^"]*"\s*\/?>/, ({ tagline }) => `<meta property="og:description" content="${escapeHtml(tagline)}" />`],
  [/<meta property="og:image" content="[^"]*"\s*\/?>/, (settings) => `<meta property="og:image" content="${pictureFor(settings)}" />`],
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
