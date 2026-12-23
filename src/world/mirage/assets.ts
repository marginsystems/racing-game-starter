import { loadBytes } from '../load-bytes.ts';
import { BAKED } from './baked.ts';
import { loadDress, type Dress } from './dress.ts';
import { loadFlora, type FloraAssets } from './flora.ts';
import { loadLand, type LandAssets } from './land.ts';
import { loadPoles, type PoleAssets } from './poles.ts';
import { PROBES } from './probes.ts';
import { loadRocks, type RockAssets } from './rocks.ts';
import { loadTown, type TownAssets } from './town.ts';

export interface MirageAssets {
  readonly land: LandAssets;
  readonly rocks: RockAssets;
  readonly dress: Dress;
  readonly flora: FloraAssets;
  readonly town: TownAssets;
  readonly poles: PoleAssets;
  readonly light: ArrayBuffer | null;
  readonly probes: ArrayBuffer | null;
}

async function loadLightFile(url: string): Promise<ArrayBuffer | null> {
  return loadBytes(url).catch((error: unknown) => {
    console.error(error);
    return null;
  });
}

let pending: Promise<MirageAssets> | null = null;
let ready: MirageAssets | null = null;

export async function prepareMirage(): Promise<MirageAssets> {
  pending ??= Promise.all([loadLand(), loadRocks(), loadDress(), loadFlora(), loadTown(), loadPoles(), loadLightFile(BAKED.file), loadLightFile(PROBES.file)]).then(([land, rocks, dress, flora, town, poles, light, probes]) => {
    ready = { land, rocks, dress, flora, town, poles, light, probes };
    return ready;
  }).catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

export function mirageAssets(): MirageAssets {
  if (!ready) throw new Error('Load the Mirage Coast before building it');
  return ready;
}
