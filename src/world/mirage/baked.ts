import * as THREE from 'three';
import type { MirageUniforms } from './finish.ts';

export const BAKED = {
  file: 'mirage/light.bin',
  mark: 0x4d494c32,
  header: 72,
  channels: 8,
} as const;

export interface LitMesh {
  readonly mesh: THREE.Mesh;
  readonly slots: number;
}

const takers = new WeakSet<THREE.Object3D>();

export function takesLight<T extends THREE.Mesh>(mesh: T): T {
  takers.add(mesh);
  return mesh;
}

function slotsOf(mesh: THREE.Mesh): number {
  return mesh instanceof THREE.InstancedMesh ? mesh.count : mesh.geometry.getAttribute('position').count;
}

export function collectLit(root: THREE.Object3D): LitMesh[] {
  const found: LitMesh[] = [];
  root.traverse((object) => {
    if (takers.has(object) && object instanceof THREE.Mesh) found.push({ mesh: object, slots: slotsOf(object) });
  });
  return found;
}

function lightAttribute(mesh: THREE.Mesh, slots: number): THREE.BufferAttribute {
  const values = new Uint8Array(slots * 4).fill(255);
  return mesh instanceof THREE.InstancedMesh ? new THREE.InstancedBufferAttribute(values, 4, true) : new THREE.BufferAttribute(values, 4, true);
}

export function prepareLight(lit: readonly LitMesh[]): void {
  for (const { mesh, slots } of lit) {
    mesh.geometry.setAttribute('aBakeDay', lightAttribute(mesh, slots));
    mesh.geometry.setAttribute('aBakeNight', lightAttribute(mesh, slots));
  }
}

export function spreadLight(lit: readonly LitMesh[], buffer: ArrayBuffer): boolean {
  const total = lit.reduce((sum, { slots }) => sum + slots, 0), view = new DataView(buffer);
  if (buffer.byteLength !== BAKED.header + total * BAKED.channels || view.getUint32(0) !== BAKED.mark || view.getUint32(4) !== total) return false;
  const source = new Uint8Array(buffer, BAKED.header);
  let at = 0;
  for (const { mesh, slots } of lit) {
    for (const name of ['aBakeDay', 'aBakeNight']) {
      const attribute = mesh.geometry.getAttribute(name);
      attribute.array.set(source.subarray(at, at + slots * 4));
      attribute.needsUpdate = true;
      at += slots * 4;
    }
  }
  return true;
}

export function lightMeshes(root: THREE.Object3D, shared: MirageUniforms, file: ArrayBuffer | null): void {
  const lit = collectLit(root);
  prepareLight(lit);
  if (!file) return;
  if (spreadLight(lit, file)) shared.uBaked.value = 1;
  else console.error(new Error(`${BAKED.file} does not match the course`));
}
