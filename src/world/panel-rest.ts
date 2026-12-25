import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';

export const REST = { turn: 0.004, fade: 0.3, reach: 1.2 } as const;

export class PanelRest {
  private readonly skins: readonly { readonly position: THREE.BufferAttribute; readonly corners: Uint32Array }[];
  private readonly down = new THREE.Vector3();
  private readonly foot = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private shape = -1;

  constructor(meshes: readonly THREE.Mesh[]) {
    this.skins = meshes.flatMap(({ geometry }) => {
      const { index } = geometry, position = geometry.getAttribute('position');
      if (!(position instanceof THREE.BufferAttribute)) return [];
      return [{ position, corners: Uint32Array.from(new Set(index ? index.array : Array.from({ length: position.count }, (_, i) => i))) }];
    });
  }

  lowest(pose: THREE.Matrix4): number {
    const [, x = 0, , , , y = 0, , , , z = 0, , , , lift = 0] = pose.elements, shape = this.skins.reduce((sum, { position }) => sum + position.version, 0);
    this.way.set(x, y, z);
    if (shape !== this.shape || this.way.distanceTo(this.down) > REST.turn) this.find(shape);
    return this.way.dot(this.foot) + lift;
  }

  private find(shape: number): void {
    const { x, y, z } = this.down.copy(this.way);
    this.shape = shape;
    let low = Infinity;
    for (const { position: { array }, corners } of this.skins) for (const corner of corners) {
      const height = x * (array[corner * 3] ?? 0) + y * (array[corner * 3 + 1] ?? 0) + z * (array[corner * 3 + 2] ?? 0);
      if (height >= low) continue;
      low = height;
      this.foot.fromArray(array, corner * 3);
    }
  }
}

export function restingRise(height: number, clear: number, reach: number): number {
  const above = Math.max(0, height), gap = clear + reach;
  return Math.max(0, above + gap * clamp(above / REST.fade, 0, 1)) - height - gap;
}
