export const SKY_NAMES = ['night', 'sunset'] as const;
export type SkyName = (typeof SKY_NAMES)[number];

export const TRACK_NAMES = ['city', 'mirage'] as const;
export type TrackName = (typeof TRACK_NAMES)[number];

export interface GameSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly rain: boolean;
  readonly track: TrackName;
  readonly sky: SkyName;
  readonly speed: number;
  readonly nitro: number;
}

export type GameFile = Pick<GameSettings, 'name' | 'tagline' | 'paint'> & Partial<Pick<GameSettings, 'rain' | 'speed' | 'nitro'>> & { readonly track?: string; readonly sky?: string };

export const LIMITS = { speed: [0.7, 1.5], nitro: [0.5, 8] } as const;

const within = ([least, most]: readonly [number, number], value: unknown): number => (typeof value === 'number' ? Math.min(most, Math.max(least, value)) : 1);

const oneOf = <T extends string>(known: readonly [T, ...T[]], value: unknown): T => known.find((name) => name === value) ?? known[0];

export function readSettings({ name, tagline, paint, rain = true, track, sky, speed, nitro }: GameFile): GameSettings {
  return {
    name, tagline, paint, rain,
    track: oneOf(TRACK_NAMES, track),
    sky: oneOf(SKY_NAMES, sky),
    speed: within(LIMITS.speed, speed),
    nitro: within(LIMITS.nitro, nitro),
  };
}

const SAMPLE: GameFile = { name: 'Rainline', tagline: 'Night drift racing in the rain', paint: '#d8dde3' };

export function settingsInPage(page: Pick<Document, 'getElementById'> | undefined): GameFile {
  const written = page?.getElementById('game-settings')?.textContent;
  return written ? { ...SAMPLE, ...(JSON.parse(written) as Partial<GameFile>) } : SAMPLE;
}

export const GAME = readSettings(settingsInPage(globalThis.document));

export const longestWord = (name: string): number => Math.max(1, ...name.split(/\s+/).map((word) => [...word].length));

export const storageKey = (name: string): string => `game.${name}`;
