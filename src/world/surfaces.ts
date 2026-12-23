import * as THREE from 'three';

export const SURFACES = {
  anisotropy: 16,
  directory: 'textures',
  workerLimit: 2,
  scanDeadlineMs: 6000,
} as const;

export const SCANNED_SURFACES = ['asphalt', 'brick', 'concrete', 'hill_grass', 'road_shoulder', 'rock', 'sidewalk', 'stucco'] as const;
export const MATTE_SURFACES = ['bark', 'grass', 'hill_rock'] as const;
export type ScannedSurface = (typeof SCANNED_SURFACES)[number];
export type MatteSurface = (typeof MATTE_SURFACES)[number];

type SurfaceChannel = 'diff' | 'nor_gl' | 'rough';

export interface SurfaceMaps {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.Texture;
  readonly roughnessMap: THREE.Texture;
}

export const surfaceUrl = (name: ScannedSurface | MatteSurface | 'facade', kind: SurfaceChannel): string => `${SURFACES.directory}/${name}_${kind}.jpg`;

const loader = new THREE.TextureLoader();
const compressedScans = new Map<string, THREE.CompressedTexture>();
let scanPreparation: Promise<void> | undefined;

async function transcodeScans(renderer: THREE.WebGLRenderer): Promise<void> {
  const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js');
  const manager = new THREE.LoadingManager();
  const ktx = new KTX2Loader(manager).detectSupport(renderer).setWorkerLimit(SURFACES.workerLimit);
  const supported = ktx.workerConfig;
  if (!(supported.etc1Supported || supported.etc2Supported || supported.dxtSupported || supported.bptcSupported || supported.pvrtcSupported)) return;
  const scans = (['asphalt', 'concrete'] as const).flatMap(name =>
    (['diff', 'nor_gl', 'rough'] as const).map(kind => surfaceUrl(name, kind)));
  let accepting = true;
  const loads = Promise.allSettled(scans.map(async url => {
    const texture = await ktx.loadAsync(url.replace(/\.jpg$/, '.ktx2'));
    if (accepting) compressedScans.set(url, texture);
    else texture.dispose();
  }));
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([loads, new Promise<void>(resolve => {
      timeout = setTimeout(() => {
        manager.abort();
        resolve();
      }, SURFACES.scanDeadlineMs);
    })]);
  } finally {
    accepting = false;
    clearTimeout(timeout);
    if (ktx.transcoderPending) ktx.dispose();
  }
}

export function prepareSurfaceScans(renderer: THREE.WebGLRenderer): Promise<void> {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return Promise.resolve();
  scanPreparation ??= transcodeScans(renderer).catch(() => undefined);
  return scanPreparation;
}

interface SharedImage {
  readonly first: THREE.Texture;
  readonly others: THREE.Texture[];
}

const sharing = new Map<string, SharedImage>();

function sharedImageTexture(url: string): THREE.Texture {
  const shared = sharing.get(url);
  if (shared === undefined) {
    const others: THREE.Texture[] = [];
    const first = loader.load(url, () => {
      for (const texture of others) texture.needsUpdate = true;
    });
    sharing.set(url, { first, others });
    return first;
  }
  const texture = new THREE.Texture();
  texture.source = shared.first.source;
  if (shared.first.version > 0) texture.needsUpdate = true;
  shared.others.push(texture);
  return texture;
}

export function tiledTexture(url: string, colour: boolean, repeatU: number, repeatV: number): THREE.Texture {
  const texture = compressedScans.get(url)?.clone() ?? sharedImageTexture(url);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatU, repeatV);
  texture.anisotropy = SURFACES.anisotropy;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function surfaceMaps(name: ScannedSurface, repeatU: number = 1, repeatV: number = repeatU): SurfaceMaps {
  return {
    map: tiledTexture(surfaceUrl(name, 'diff'), true, repeatU, repeatV),
    normalMap: tiledTexture(surfaceUrl(name, 'nor_gl'), false, repeatU, repeatV),
    roughnessMap: tiledTexture(surfaceUrl(name, 'rough'), false, repeatU, repeatV),
  };
}
