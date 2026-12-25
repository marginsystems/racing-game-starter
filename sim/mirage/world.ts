import type { SkyName } from '../../game-settings.mjs';
import { clamp, smoothstep } from '../math.ts';
import { STATION } from './course.ts';

export interface Wave {
  readonly trigger: number;
  readonly from: number;
  readonly rate: number;
  readonly flipMetres: number;
  readonly until: number;
}

const LAP_END = 2595;

export const WAVES = {
  tunnel: { trigger: STATION.tunnelFrom + 44, from: STATION.tunnelFrom + 52, rate: 2.5, flipMetres: 74, until: 1000 },
  swap: { trigger: STATION.plateFrom - 6, from: STATION.plateFrom - 4, rate: 2.7, flipMetres: 66, until: LAP_END },
  dissolve: { trigger: STATION.spanTo - 40, from: STATION.spanTo - 54, rate: 2.2, flipMetres: 60, until: LAP_END },
} as const satisfies Record<string, Wave>;

const WAITING: Wave = { trigger: Number.POSITIVE_INFINITY, from: 0, rate: 0, flipMetres: 1, until: Number.POSITIVE_INFINITY };
const TURNED: Wave = { trigger: Number.NEGATIVE_INFINITY, from: Number.MAX_SAFE_INTEGER, rate: 0, flipMetres: 1, until: Number.POSITIVE_INFINITY };

export const PLATE_WAVE: Wave = { trigger: STATION.tunnelTo + 12, from: STATION.plateFrom + 16, rate: 2.7, flipMetres: 40, until: STATION.shoreFrom + 40 };

export const TURN = {
  nightFrom: STATION.plateFrom + 34,
  nightTo: STATION.plateTo + 26,
  dayFrom: STATION.spanTo - 14,
  dayTo: STATION.spanTo + 76,
  duskFrom: STATION.tunnelTo - 130,
  duskTo: STATION.tunnelTo - 70,
  duskFadeFrom: STATION.rampTo + 24,
  duskFadeTo: STATION.spanFrom + 70,
  shelterMetres: 26,
} as const;

export function tilePhase(wave: Wave, station: number, tile: number, delay = 0): number {
  if (station < wave.trigger || station >= wave.until) return 0;
  const front = wave.rate === 0 ? wave.from : wave.from + (station - wave.trigger) * wave.rate;
  return clamp((front - tile - delay) / wave.flipMetres, 0, 1);
}

export type CoastLight = SkyName;
type HeldLight = Exclude<CoastLight, 'day-to-night'>;
export type WaveName = keyof typeof WAVES | 'plates';
export type Waves = Readonly<Record<WaveName, Wave>>;

const LAP_WAVES: Waves = { ...WAVES, plates: PLATE_WAVE };
const STILL_WAVES: Waves = { tunnel: WAITING, swap: WAITING, dissolve: WAITING, plates: WAITING };
const NIGHT_WAVES: Waves = { ...STILL_WAVES, swap: TURNED };

export function nightPhase(station: number, tile: number, delay = 0, { swap, dissolve }: Waves = LAP_WAVES): number {
  if (station >= swap.until) return 0;
  return tilePhase(swap, station, tile, delay) * (1 - tilePhase(dissolve, station, tile, delay));
}

export function nightShare(station: number): number {
  return clamp((station - TURN.nightFrom) / (TURN.nightTo - TURN.nightFrom), 0, 1)
    * (1 - clamp((station - TURN.dayFrom) / (TURN.dayTo - TURN.dayFrom), 0, 1));
}

export function duskShare(station: number): number {
  return smoothstep(TURN.duskFrom, TURN.duskTo, station) * (1 - smoothstep(TURN.duskFadeFrom, TURN.duskFadeTo, station));
}

export function tunnelShelter(station: number): number {
  return smoothstep(STATION.tunnelFrom - TURN.shelterMetres / 2, STATION.tunnelFrom + TURN.shelterMetres, station)
    * (1 - smoothstep(STATION.tunnelTo - TURN.shelterMetres * 2, STATION.tunnelTo + TURN.shelterMetres / 2, station));
}

export interface WorldMoment {
  readonly station: number;
  readonly night: number;
  readonly dusk: number;
  readonly shelter: number;
  readonly gallery: number;
}

export interface CoastTime {
  readonly light: CoastLight;
  readonly waves: Waves;
  readonly changes: boolean;
  readonly city: boolean;
  at(station: number, shown?: number): WorldMoment;
}

const HELD: Readonly<Record<HeldLight, { readonly night: number; readonly dusk: number }>> = {
  sunrise: { night: 0, dusk: 1 },
  day: { night: 0, dusk: 0 },
  sunset: { night: 0, dusk: 1 },
  night: { night: 1, dusk: 0 },
};

export function coastTime(light: CoastLight): CoastTime {
  if (light === 'day-to-night') return { light, waves: LAP_WAVES, changes: true, city: true, at: worldAt };
  const held = HELD[light], city = light === 'night';
  return { light, waves: city ? NIGHT_WAVES : STILL_WAVES, changes: false, city, at: (station) => ({ station, ...held, shelter: tunnelShelter(station), gallery: 0 }) };
}

export function worldAt(station: number, shown = station): WorldMoment {
  return { station, night: nightShare(shown), dusk: duskShare(shown), shelter: tunnelShelter(station), gallery: tilePhase(WAVES.tunnel, shown, station) };
}
