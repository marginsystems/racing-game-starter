import * as THREE from 'three';

export const quickAsked = (search: string): boolean => new URLSearchParams(search).get('quick') === '1';

export const QUICK_LOOK = quickAsked(globalThis.location?.search ?? '');

const leftOut = new WeakSet<THREE.Light>();

export function leaveOutDarkLights(scene: THREE.Object3D): void {
  scene.traverse((part) => {
    if (!(part instanceof THREE.Light)) return;
    if (part.intensity === 0 && part.visible) {
      part.visible = false;
      leftOut.add(part);
    } else if (part.intensity > 0 && leftOut.delete(part)) part.visible = true;
  });
}
