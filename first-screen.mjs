import { lightOn } from './game-settings.mjs';

export const PICTURE_COLOURS = {
  white: '#d8dde3', black: '#15171c', red: '#e8102a', orange: '#ff6a13', yellow: '#ffc400',
  green: '#1fae54', teal: '#19c3d6', blue: '#1f6fe5', purple: '#7a2ff0', pink: '#ff3fa4', rose: '#ff2a6d',
};
const PICTURED = {
  city: { night: 'city', sunset: 'sunset' },
  mirage: { 'day-to-night': 'mirage', day: 'mirage', sunrise: 'mirage-sunrise', sunset: 'mirage-sunset', night: 'mirage-night' },
};
const RAINED_ON = ['city', 'sunset', 'mirage-night'];
export const PICTURE_PLACES = [...new Set(Object.values(PICTURED).flatMap((places) => Object.values(places)))].flatMap((place) => (RAINED_ON.includes(place) ? [place, `${place}-dry`] : [place]));

const DEGREES_FOR_LIGHTNESS = 75;

function seen(colour) {
  const [red, green, blue] = [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const middle = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const lightness = 0.2104542553 * long + 0.793617785 * middle - 0.0040720468 * short;
  const redness = 1.9779984951 * long - 2.428592205 * middle + 0.4505937099 * short;
  const yellowness = 0.0259040371 * long + 0.7827717662 * middle - 0.808675766 * short;
  const tinted = Math.hypot(redness, yellowness) >= Math.max(0.03, 0.07 * Math.abs(2 * lightness - 1));
  return { lightness, tinted, hue: (Math.atan2(yellowness, redness) * 180) / Math.PI };
}

const turnBetween = (one, other) => Math.abs(((one - other + 540) % 360) - 180);

export function pictureColour(paint) {
  const wanted = seen(paint);
  const [nearest] = Object.entries(PICTURE_COLOURS)
    .map(([name, colour]) => ({ name, ...seen(colour) }))
    .filter(({ tinted }) => tinted === wanted.tinted)
    .map(({ name, hue, lightness }) => ({ name, far: (wanted.tinted ? turnBetween(hue, wanted.hue) : 0) + DEGREES_FOR_LIGHTNESS * Math.abs(lightness - wanted.lightness) }))
    .sort((one, other) => one.far - other.far);
  return nearest.name;
}

export function picturePlace({ track, sky, rain }) {
  const course = track === 'mirage' ? 'mirage' : 'city', place = PICTURED[course][lightOn(course, sky)];
  return rain === false && RAINED_ON.includes(place) ? `${place}-dry` : place;
}

export const pictureFor = ({ paint, ...start }) => `share/${picturePlace(start)}-${pictureColour(paint)}.jpg`;

export const LONG_NAME = 12;

export const titleOf = (name) => ({
  text: name.toUpperCase(),
  long: name.length > LONG_NAME,
  word: Math.max(1, ...name.split(/\s+/).map((word) => [...word].length)),
});
