import type { CityLight } from '../../game-settings.mjs';
import type { GradeLook, GradeTint } from './world-grade.ts';

export interface TimeOfDay {
  readonly sun: {
    readonly direction: readonly [number, number, number];
    readonly colour: number;
    readonly intensity: number;
    readonly disc: GradeTint;
    readonly discRadians: number;
    readonly halo: GradeTint;
    readonly haloFalloff: number;
  };
  readonly zenith: GradeTint;
  readonly horizon: GradeTint;
  readonly glow: GradeTint;
  readonly glowFollowsSun: number;
  readonly cloud: GradeTint;
  readonly fill: { readonly sky: number; readonly ground: number; readonly intensity: number };
  readonly fog: { readonly colour: number; readonly density: number };
  readonly environmentIntensity: number;
  readonly exposure: number;
  readonly daylight: number;
  readonly nightPhotos: boolean;
  readonly look: GradeLook;
}

export const TIMES_OF_DAY: Readonly<Record<CityLight, TimeOfDay>> = {
  night: {
    sun: { direction: [0.35, 0.5, -0.8], colour: 0xc9d4ec, intensity: 1.5, disc: [1.5, 1.6, 1.85], discRadians: 0.032, halo: [0.15, 0.164, 0.2], haloFalloff: 9 },
    zenith: [0.004, 0.006, 0.013],
    horizon: [0.035, 0.038, 0.052],
    glow: [0.2, 0.125, 0.07],
    glowFollowsSun: 0,
    cloud: [0.05, 0.055, 0.08],
    fill: { sky: 0x76839c, ground: 0x2b2926, intensity: 0.3 },
    fog: { colour: 0x0f1218, density: 0.0021 },
    environmentIntensity: 2.2,
    exposure: 1.15,
    daylight: 0,
    nightPhotos: true,
    look: { shadows: [0.96, 0.98, 1.1], lights: [1.05, 0.99, 0.96], contrast: 1.06, saturation: 1.26, vibrance: 0.4 },
  },
  sunset: {
    sun: { direction: [0.35, 0.2, -0.8], colour: 0xffa765, intensity: 2.6, disc: [9, 5.4, 2.4], discRadians: 0.03, halo: [0.8, 0.36, 0.12], haloFalloff: 4 },
    zenith: [0.075, 0.1, 0.23],
    horizon: [0.42, 0.21, 0.19],
    glow: [0.95, 0.36, 0.09],
    glowFollowsSun: 1,
    cloud: [0.62, 0.25, 0.19],
    fill: { sky: 0xb08fa8, ground: 0x5a4034, intensity: 0.75 },
    fog: { colour: 0x7d5a55, density: 0.0014 },
    environmentIntensity: 0.9,
    exposure: 1,
    daylight: 0.42,
    nightPhotos: false,
    look: { shadows: [0.98, 0.96, 1.08], lights: [1.06, 1, 0.92], contrast: 1.06, saturation: 1.12, vibrance: 0.25 },
  },
};
