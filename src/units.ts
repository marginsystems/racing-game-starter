import { GAME, storageKey } from './game.ts';
import { readStorage, writeStorage } from './page.ts';

export type Units = 'mph' | 'kmh';

export const UNITS_STORAGE_KEY = storageKey('units');
export const DEFAULT_UNITS: Units = 'mph';
export const UNIT_CHOICES: readonly Units[] = ['mph', 'kmh'];

const RATIO = {
  kmPerMile: 1.609344,
  metresPerFoot: 0.3048,
  metresPerKm: 1000,
} as const;

export interface SpeedDial {
  readonly most: number;
  readonly major: number;
  readonly minor: number;
  readonly label: string;
}

const LABELS: Readonly<Record<Units, string>> = { mph: 'mph', kmh: 'km/h' };
const DIAL = { mph: 200, kmh: 320, major: 40, minor: 4 } as const;

export const speedUnit = (units: Units): string => LABELS[units];
export const speedDial = (units: Units, speed: number = GAME.speed): SpeedDial => ({
  most: Math.ceil(DIAL[units] * speed / DIAL.major) * DIAL.major, major: DIAL.major, minor: DIAL.minor, label: LABELS[units],
});
export const speedIn = (units: Units, kmh: number): number => (units === 'mph' ? kmh / RATIO.kmPerMile : kmh);

export function parseUnits(stored: string | null): Units {
  return UNIT_CHOICES.find((choice) => choice === stored) ?? DEFAULT_UNITS;
}

export function lengthText(units: Units, metres: number): string {
  return units === 'mph' ? `${Math.round(metres / RATIO.metresPerFoot)} ft` : `${Math.round(metres)} m`;
}

export function courseText(units: Units, metres: number): string {
  const km = metres / RATIO.metresPerKm;
  return units === 'mph' ? `${(km / RATIO.kmPerMile).toFixed(1)} mi` : `${km.toFixed(1)} km`;
}

export interface UnitsSetting {
  readonly current: Units;
  set(units: Units): void;
  onChange(handler: (units: Units) => void): void;
}

export function createUnitsSetting(read: (key: string) => string | null, write: (key: string, value: string) => void): UnitsSetting {
  let current = parseUnits(read(UNITS_STORAGE_KEY));
  const handlers: ((units: Units) => void)[] = [];
  return {
    get current() { return current; },
    set(units) {
      if (units === current) return;
      current = units;
      write(UNITS_STORAGE_KEY, units);
      for (const handler of handlers) handler(units);
    },
    onChange(handler) { handlers.push(handler); },
  };
}

export const UNITS = createUnitsSetting(readStorage, writeStorage);
