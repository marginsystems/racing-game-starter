export const SKY_NAMES = ['night', 'sunset'] as const;
export type SkyName = (typeof SKY_NAMES)[number];

export interface GameSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly rain: boolean;
  readonly sky: SkyName;
  readonly speed: number;
  readonly nitro: number;
}

export type GameFile = Pick<GameSettings, 'name' | 'tagline' | 'paint'> & Partial<Pick<GameSettings, 'rain' | 'speed' | 'nitro'>> & { readonly sky?: string };

export const LIMITS = { speed: [0.5, 2], nitro: [0.25, 4] } as const;

const within = ([least, most]: readonly [number, number], value: number): number => Math.min(most, Math.max(least, value));

export function readSettings({ name, tagline, paint, rain = true, sky, speed = 1, nitro = 1 }: GameFile): GameSettings {
  return {
    name, tagline, paint, rain,
    sky: SKY_NAMES.find((known) => known === sky) ?? 'night',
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
