import { LIMITS, MODE_NAMES, SKY_NAMES, MODE_POWER, TRACK_NAMES, type ModeName, type SkyName, type TrackName } from '../game-settings.mjs';

export interface GameSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly rain: boolean;
  readonly track: TrackName;
  readonly sky?: SkyName;
  readonly mode: ModeName;
  readonly speed: number;
  readonly nitro: number;
}

export type GameFile = Pick<GameSettings, 'name' | 'tagline' | 'paint'> & Partial<Pick<GameSettings, 'rain' | 'speed' | 'nitro'>> & { readonly track?: string; readonly sky?: string; readonly mode?: string };

const within = ([least, most]: readonly [number, number], value: unknown, stock: number): number => (typeof value === 'number' ? Math.min(most, Math.max(least, value)) : stock);

const oneOf = <T extends string>(known: readonly T[], value: unknown): T | undefined => known.find((name) => name === value);

export function readSettings({ name, tagline, paint, rain = true, track, sky, mode, speed, nitro }: GameFile): GameSettings {
  const light = oneOf(SKY_NAMES, sky), play = oneOf(MODE_NAMES, mode) ?? MODE_NAMES[0], stock = MODE_POWER[play];
  return {
    name, tagline, paint, rain,
    track: oneOf(TRACK_NAMES, track) ?? TRACK_NAMES[0],
    ...(light ? { sky: light } : {}),
    mode: play,
    speed: within(LIMITS.speed, speed, stock.speed),
    nitro: within(LIMITS.nitro, nitro, stock.nitro),
  };
}

const SAMPLE: GameFile = { name: 'Rainline', tagline: 'Night drift racing in the rain', paint: '#d8dde3' };

export function settingsInPage(page: Pick<Document, 'getElementById'> | undefined): GameFile {
  const written = page?.getElementById('game-settings')?.textContent;
  return written ? { ...SAMPLE, ...(JSON.parse(written) as Partial<GameFile>) } : SAMPLE;
}

export const GAME = readSettings(settingsInPage(globalThis.document));

export interface Play {
  readonly scored: boolean;
  readonly nitro: boolean;
}

export const playOf = ({ mode, nitro }: Pick<GameSettings, 'mode' | 'nitro'>): Play => ({ scored: mode === 'race', nitro: nitro > 0 });

export const PLAY = playOf(GAME);

export const storageKey = (name: string): string => `game.${name}`;
