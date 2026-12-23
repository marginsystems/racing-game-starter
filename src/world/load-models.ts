import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function loadModels(...urls: readonly string[]): Promise<PromiseSettledResult<GLTF>[]> {
  const draco = new DRACOLoader(), loader = new GLTFLoader().setDRACOLoader(draco);
  try {
    return await Promise.allSettled(urls.map((url) => loader.loadAsync(url)));
  } finally {
    draco.dispose();
  }
}

export async function loadModel(url: string): Promise<GLTF> {
  const [result] = await loadModels(url);
  if (result?.status !== 'fulfilled') throw result?.reason ?? new Error(`Missing ${url}`);
  return result.value;
}
