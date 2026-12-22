export const LOOP_SOUNDS = [
  'engine-loop', 'engine-idle-loop', 'engine-low-loop', 'engine-mid-loop', 'engine-high-loop', 'skid-loop', 'skid-loop-2', 'rain-loop', 'rain-heavy-loop',
  'wind-loop', 'road-wet-loop', 'gravel-loop', 'scrape-loop', 'nitro-loop',
] as const;

export const SHOT_SOUNDS = [
  'impact', 'impact-heavy', 'impact-light', 'boost', 'boost-1', 'boost-2', 'boost-3', 'boost-end', 'boost-end-1', 'boost-end-2', 'boost-end-3',
  'engine-start', 'gear-shift', 'gear-shift-1', 'gear-shift-2', 'gear-shift-3', 'turbo-blowoff', 'turbo-blowoff-1', 'turbo-blowoff-2', 'turbo-blowoff-3', 'turbo-blowoff-4',
  'backfire-1', 'backfire-2', 'backfire-3', 'backfire-4', 'tyre-chirp', 'splash',
  'radio-static-1', 'radio-static-2', 
  'thunder-1', 'thunder-2', 'ui-hover', 'ui-click', 'ui-start', 'countdown-beep', 'countdown-go', 'lap-complete', 'best-lap', 'score-bank', 'combo-up', 'drift-fail', 'horn',
] as const;


export type LoopSound = (typeof LOOP_SOUNDS)[number];
export type ShotSound = (typeof SHOT_SOUNDS)[number];
export type SoundName = LoopSound | ShotSound;

export const ALL_SOUNDS: readonly SoundName[] = [...LOOP_SOUNDS, ...SHOT_SOUNDS];

export const FALLBACK_SOUNDS: Partial<Record<SoundName, string>> = {
  'engine-loop': 'audio/fallback/engine.ogg',
  'skid-loop': 'audio/fallback/skid.ogg',
  impact: 'audio/fallback/impact.ogg',
};

export const soundUrl = (name: SoundName): string => `audio/${name}.ogg`;

export function soundUrls(name: SoundName): string[] {
  const fallback = FALLBACK_SOUNDS[name];
  return [soundUrl(name), ...(fallback ? [fallback] : [])];
}

export const ENGINE_MIX = {
  layerWidth: 0.3,
  minRate: 0.88,
  maxRate: 1.5,
  rateSlope: 0.95,
  singleMinRate: 0.82,
  singleSpan: 1.15,
} as const;

export const ENGINE_LAYERS: readonly { readonly name: LoopSound; readonly centre: number; readonly baseRate: number }[] = [
  { name: 'engine-idle-loop', centre: 0.2, baseRate: 1 },
  { name: 'engine-low-loop', centre: 0.42, baseRate: 1.32 },
  { name: 'engine-mid-loop', centre: 0.66, baseRate: 1 },
  { name: 'engine-high-loop', centre: 0.9, baseRate: 1.04 },
];

export const TURBO_BLOWOFFS: readonly ShotSound[] = ['turbo-blowoff-1', 'turbo-blowoff-2', 'turbo-blowoff-3', 'turbo-blowoff-4'];
export const BACKFIRES: readonly ShotSound[] = ['backfire-1', 'backfire-2', 'backfire-3', 'backfire-4'];
export const BOOST_STARTS: readonly ShotSound[] = ['boost-1', 'boost-2', 'boost-3'];
export const BOOST_ENDS: readonly ShotSound[] = ['boost-end-1', 'boost-end-2', 'boost-end-3'];
export const GEAR_SHIFTS: readonly ShotSound[] = ['gear-shift-1', 'gear-shift-2', 'gear-shift-3'];
export const RADIO_STATICS: readonly ShotSound[] = ['radio-static-1', 'radio-static-2'];

export interface EngineMix {
  readonly name: LoopSound;
  readonly volume: number;
  readonly rate: number;
}

export function engineMix(rpm: number, available: readonly LoopSound[]): EngineMix[] {
  const layers = ENGINE_LAYERS.filter((layer) => available.includes(layer.name));
  if (layers.length < 2) return available.includes('engine-loop') ? [{ name: 'engine-loop', volume: 1, rate: Math.min(ENGINE_MIX.maxRate, Math.max(ENGINE_MIX.minRate, ENGINE_MIX.singleMinRate + rpm * ENGINE_MIX.singleSpan)) }] : [];
  const lowest = layers[0], highest = layers[layers.length - 1];
  const weights = layers.map((layer) => {
    if (layer === lowest && rpm <= layer.centre) return 1;
    if (layer === highest && rpm >= layer.centre) return 1;
    return Math.max(0, 1 - Math.abs(rpm - layer.centre) / ENGINE_MIX.layerWidth);
  });
  const norm = Math.sqrt(weights.reduce((sum, weight) => sum + weight * weight, 0)) || 1;
  return layers.map((layer, i) => ({
    name: layer.name,
    volume: (weights[i] ?? 0) / norm,
    rate: Math.min(ENGINE_MIX.maxRate, Math.max(ENGINE_MIX.minRate, layer.baseRate + (rpm - layer.centre) * ENGINE_MIX.rateSlope)),
  }));
}
