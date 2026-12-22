import settings from '../game.json' with { type: 'json' };

export interface GameSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly rain: boolean;
}

export const GAME: GameSettings = settings;

export const longestWord = (name: string): number => Math.max(1, ...name.split(/\s+/).map((word) => [...word].length));

export const storageKey = (name: string): string => `game.${name}`;
