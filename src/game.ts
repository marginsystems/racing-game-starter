import settings from '../game.json' with { type: 'json' };

export interface GameSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly rain: boolean;
}

export const GAME: GameSettings = settings;

export const storageKey = (name: string): string => `game.${name}`;
