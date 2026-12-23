import * as THREE from 'three';

export const SKY_PHOTO = {
  cloudy: 'hdr/sky-cloudy.webp',
  clear: 'hdr/sky-clear.webp',
  night: 'hdr/sky-night.webp',
  encodeGain: 32,
  encodeStops: 19,
  nightExposure: 0.032,
} as const;

export async function loadVisibleSkyPhoto(url: string): Promise<THREE.Texture | null> {
  try {
    const texture = await new THREE.TextureLoader().loadAsync(url);
    texture.flipY = true;
    texture.wrapS = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  } catch (error) {
    console.warn(`Could not load the photographed backdrop ${url}.`, error);
    return null;
  }
}
