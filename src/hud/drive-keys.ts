import type { Play } from '../game.ts';
import { drawControls, raceHints } from './controls-list.ts';

export const DRIVE_KEYS = { movingKmh: 15, seconds: 5 } as const;

export interface DriveKeysView {
  readonly speedKmh: number;
  readonly driftActive: boolean;
  readonly wrongWay?: boolean;
}

export interface DriveKeys {
  readonly element: HTMLElement;
  step(view: DriveKeysView, dt: number): void;
}

export function createDriveKeys(play?: Play): DriveKeys {
  const element = drawControls('keys drive-keys on', raceHints(play));
  let driven = 0, known = false;
  return {
    element,
    step({ speedKmh, driftActive, wrongWay }, dt) {
      if (known) return;
      if (speedKmh > DRIVE_KEYS.movingKmh) driven += dt;
      known = driftActive || driven >= DRIVE_KEYS.seconds;
      element.classList.toggle('on', !known && !wrongWay);
    },
  };
}
