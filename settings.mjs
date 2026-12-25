import { lstat, readdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PICTURE_COLOURS, pictureColour, pictureFor, picturePlace, titleOf } from './first-screen.mjs';
import { settingNotes, settingProblems } from './game-settings.mjs';

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function coverOf(settings) {
  const attributes = {
    place: picturePlace(settings), colour: pictureColour(settings.paint), colours: Object.keys(PICTURE_COLOURS).join(' '),
    city: picturePlace({ ...settings, track: 'city' }), mirage: picturePlace({ ...settings, track: 'mirage' }),
  };
  return `<div id="cover"${Object.entries(attributes).map(([name, value]) => ` data-${name}="${value}"`).join('')} hidden><img src="${pictureFor(settings)}" alt="" fetchpriority="high" /></div>`;
}

function coverName(name) {
  const { text, long, word } = titleOf(name);
  return `<h1 class="title"${long ? ' data-long="on"' : ''} style="--word: ${word}">${escapeHtml(text)}</h1>`;
}

const PLACES = [
  [/<title>[^<]*<\/title>/, ({ name }) => `<title>${escapeHtml(name)}</title>`],
  [/<meta name="description" content="[^"]*"\s*\/?>/, ({ tagline }) => `<meta name="description" content="${escapeHtml(tagline)}" />`],
  [/<meta property="og:title" content="[^"]*"\s*\/?>/, ({ name }) => `<meta property="og:title" content="${escapeHtml(name)}" />`],
  [/<meta property="og:description" content="[^"]*"\s*\/?>/, ({ tagline }) => `<meta property="og:description" content="${escapeHtml(tagline)}" />`],
  [/<meta property="og:image" content="[^"]*"\s*\/?>/, (settings) => `<meta property="og:image" content="${pictureFor(settings)}" />`],
  [/<div id="cover"[^>]*><img[^>]*><\/div>/, coverOf],
  [/<h1 class="title"[^>]*>[^<]*<\/h1>/, ({ name }) => coverName(name)],
  [/<script type="application\/json" id="game-settings">[^<]*<\/script>/, (settings) => `<script type="application/json" id="game-settings">${JSON.stringify(settings).replace(/</g, '\\u003c')}</script>`],
];

export function applySettings(page, settings) {
  const problems = settingProblems(settings);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return PLACES.reduce((html, [place, write]) => {
    if (!place.test(html)) throw new Error(`The page has no place for the game settings: ${place.source}`);
    return html.replace(place, () => write(settings));
  }, page);
}

const NOT_A_SOURCE = new Set(['dist', 'node_modules', '.git', '.scratch', 'game.json']);

async function timesIn(folder, skipped = new Set()) {
  const entries = (await readdir(folder, { withFileTypes: true })).filter(({ name }) => !skipped.has(name));
  const found = await Promise.all(entries.map(async (entry) => {
    const path = join(folder, entry.name);
    const own = { path, folder: entry.isDirectory(), time: (await lstat(path)).mtimeMs };
    return own.folder ? [own, ...(await timesIn(path))] : [own];
  }));
  return found.flat();
}

const FILE_CLOCK_STEP_MS = 10;

export async function writeSettings(project) {
  const beforeLooking = new Date(Date.now() - FILE_CLOCK_STEP_MS);
  const page = join(project, 'dist', 'index.html');
  const settings = JSON.parse(await readFile(join(project, 'game.json'), 'utf8'));
  const problems = settingProblems(settings);
  if (problems.length > 0) {
    console.error([...problems, 'Nothing was changed.'].join('\n'));
    return false;
  }
  const [html, sources, built] = await Promise.all([readFile(page, 'utf8'), timesIn(project, NOT_A_SOURCE), timesIn(join(project, 'dist'))]);
  const files = built.filter((entry) => !entry.folder);
  const oldest = Math.min(...files.map(({ time }) => time));
  await writeFile(page, applySettings(html, settings));
  if (sources.every(({ time }) => time <= oldest)) await Promise.all(files.map(({ path }) => utimes(path, beforeLooking, beforeLooking)));
  console.log([`dist/index.html is now "${settings.name}"`, ...settingNotes(settings)].join('\n'));
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && !await writeSettings(dirname(fileURLToPath(import.meta.url)))) process.exitCode = 1;
