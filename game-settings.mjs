export const TRACK_NAMES = ['city', 'mirage'];
export const SKY_NAMES = ['sunrise', 'day', 'sunset', 'night', 'day-to-night'];
export const MODE_NAMES = ['race', 'drive'];
export const LIMITS = { speed: [0.6, 1.5], nitro: [0.5, 8] };
export const MODE_POWER = { race: { speed: 1, nitro: 1 }, drive: { speed: 0.6, nitro: 0 } };

const PLACES = {
  city: { name: 'the city', own: 'night', lights: ['sunset', 'night'], nearest: { sunrise: 'sunset', day: 'sunset', 'day-to-night': 'night' } },
  mirage: { name: 'the coast road', own: 'day-to-night', lights: SKY_NAMES, nearest: {} },
};

export function lightOn(track, sky) {
  const { own, lights, nearest } = PLACES[track] ?? PLACES.city;
  return lights.includes(sky) ? sky : nearest[sky] ?? own;
}

const quoted = (names) => names.map((name) => `"${name}"`).join(', ').replace(/, ([^,]*)$/, ' or $1');
const words = { takes: 'some text', fits: (value) => typeof value === 'string' && value.trim() !== '' };
const oneOf = (names) => ({ takes: quoted(names), fits: (value) => names.includes(value) });
const between = ([least, most]) => ({ takes: `a number from ${least} to ${most}`, fits: (value) => typeof value === 'number' && value >= least && value <= most });

export const SETTINGS = {
  name: { ...words, needed: true },
  tagline: { ...words, fits: (value) => typeof value === 'string', needed: true },
  paint: { takes: 'a colour such as "#e8102a"', fits: (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value), needed: true },
  rain: { takes: 'true or false', fits: (value) => typeof value === 'boolean' },
  track: oneOf(TRACK_NAMES),
  mode: oneOf(MODE_NAMES),
  sky: oneOf(SKY_NAMES),
  speed: between(LIMITS.speed),
  nitro: between(LIMITS.nitro),
};

export function settingProblems(settings) {
  return Object.entries(SETTINGS).flatMap(([name, { takes, fits, needed = false }]) => {
    const value = settings[name];
    if (value === undefined) return needed ? [`game.json has no "${name}". It takes ${takes}.`] : [];
    return fits(value) ? [] : [`game.json has ${JSON.stringify(value)} for "${name}". It takes ${takes}.`];
  });
}

const AS_WRITTEN = { sunset: 'at sunset', night: 'at night' };

export function settingNotes({ track = 'city', sky }) {
  if (sky === undefined) return [];
  const shown = lightOn('city', sky);
  if (shown === sky) return [];
  const where = track === 'city' ? 'where the game starts' : 'which the player can pick in the menu';
  const coast = sky === 'day-to-night' ? 'goes from day to night' : `has it all the way round`;
  return [`The city, ${where}, has no "${sky}": it is ${AS_WRITTEN[shown]} there, the nearest light it has. The coast road ${coast}.`];
}
