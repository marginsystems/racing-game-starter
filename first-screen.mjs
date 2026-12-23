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

export const picturePlace = ({ track, sky }) => (track === 'mirage' ? 'mirage' : sky === 'sunset' ? 'sunset' : 'city');

export const pictureFor = ({ paint, track, sky }) => `share/${picturePlace({ track, sky })}-${pictureColour(paint)}.jpg`;

export const LONG_NAME = 12;

export const titleOf = (name) => ({
  text: name.toUpperCase(),
  long: name.length > LONG_NAME,
  word: Math.max(1, ...name.split(/\s+/).map((word) => [...word].length)),
});
