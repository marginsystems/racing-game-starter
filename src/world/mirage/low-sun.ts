import type { CoastLight } from '../../../sim/mirage/world.ts';
import type { GradeLook } from '../../render/world-grade.ts';

type Triple = readonly [number, number, number];

export interface ActLight {
  readonly sun: Triple;
  readonly sunColour: number;
  readonly sunIntensity: number;
  readonly environment: number;
  readonly fog: Triple;
  readonly fogDensity: number;
  readonly exposure: number;
}

export interface WaterMood {
  readonly deep: Triple;
  readonly shallow: Triple;
  readonly foam: Triple;
  readonly sun: Triple;
}

export interface LowSun {
  readonly act: ActLight;
  readonly photo: { readonly tint: Triple; readonly gain: number };
  readonly haze: { readonly near: Triple; readonly far: Triple; readonly fall: number; readonly share: number };
  readonly look: GradeLook;
  readonly water: WaterMood;
  readonly baked: Triple;
  readonly probes: Triple;
  readonly road: Triple;
  readonly windows: number;
}

const LOW_WAY: Triple = [0.86, 0.2, 0.32];

export const LOW_SUN = {
  sunset: {
    act: { sun: LOW_WAY, sunColour: 0xffb07e, sunIntensity: 5.4, environment: 1.45, fog: [0.62, 0.45, 0.38], fogDensity: 0.00092, exposure: 1.06 },
    photo: { tint: [1.22, 0.94, 0.78], gain: 0.7 },
    haze: { near: [1.2, 0.74, 0.48], far: [0.6, 0.43, 0.38], fall: 8, share: 0.7 },
    look: { shadows: [0.92, 1.02, 0.98], lights: [1.05, 0.99, 0.94], contrast: 1.18, saturation: 1.14, vibrance: 0.34 },
    water: { deep: [0.018, 0.034, 0.046], shallow: [0.06, 0.09, 0.09], foam: [0.42, 0.33, 0.27], sun: [3.4, 1.9, 0.9] },
    baked: [1.95, 1.52, 1.44], probes: [1.72, 1.24, 1.18], road: [1.42, 1.04, 0.74], windows: 0.55,
  },
  sunrise: {
    act: { sun: LOW_WAY, sunColour: 0xffc6a0, sunIntensity: 4.9, environment: 1.5, fog: [0.66, 0.55, 0.56], fogDensity: 0.0012, exposure: 1.1 },
    photo: { tint: [1.12, 0.98, 1.02], gain: 0.92 },
    haze: { near: [1.3, 0.92, 0.72], far: [0.62, 0.56, 0.64], fall: 6, share: 0.78 },
    look: { shadows: [0.95, 0.99, 1.07], lights: [1.05, 1, 0.96], contrast: 1.08, saturation: 1.06, vibrance: 0.3 },
    water: { deep: [0.022, 0.05, 0.068], shallow: [0.08, 0.13, 0.14], foam: [0.52, 0.43, 0.4], sun: [3.4, 2.3, 1.5] },
    baked: [1.9, 1.6, 1.62], probes: [1.68, 1.34, 1.4], road: [1.3, 1.08, 0.94], windows: 0.16,
  },
} as const satisfies Record<string, LowSun>;

export const lowSunOf = (light: CoastLight): LowSun => (light === 'sunrise' ? LOW_SUN.sunrise : LOW_SUN.sunset);
