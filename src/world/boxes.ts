import * as THREE from 'three';
import type { TrackSample } from '../../sim/track.ts';

export interface BoxPlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly size: readonly [number, number, number];
}

const yawOf = (sample: TrackSample): number => Math.atan2(sample.tx, sample.tz);

export function beside(sample: TrackSample, lateral: number, y: number, size: readonly [number, number, number]): BoxPlacement {
  return { x: sample.x + sample.nx * lateral, y, z: sample.z + sample.nz * lateral, yaw: yawOf(sample), size };
}

export function boxes(placements: readonly BoxPlacement[], material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, placements.length);
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  placements.forEach((placement, i) => {
    rotation.setFromAxisAngle(up, placement.yaw);
    mesh.setMatrixAt(i, matrix.compose(position.set(placement.x, placement.y, placement.z), rotation, scale.set(...placement.size)));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
