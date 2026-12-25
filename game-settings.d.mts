export const TRACK_NAMES: readonly ['city', 'mirage'];
export type TrackName = (typeof TRACK_NAMES)[number];

export const SKY_NAMES: readonly ['sunrise', 'day', 'sunset', 'night', 'day-to-night'];
export type SkyName = (typeof SKY_NAMES)[number];
export type CityLight = 'sunset' | 'night';

export const LIMITS: { readonly speed: readonly [number, number]; readonly nitro: readonly [number, number] };

export interface SettingRule {
  readonly takes: string;
  readonly needed?: boolean;
  fits(value: unknown): boolean;
}

export const SETTINGS: Readonly<Record<string, SettingRule>>;
export function lightOn(track: 'city', sky?: string): CityLight;
export function lightOn(track: 'mirage', sky?: string): SkyName;
export function settingProblems(settings: Readonly<Record<string, unknown>>): string[];
export function settingNotes(settings: { readonly track?: string; readonly sky?: string }): string[];
