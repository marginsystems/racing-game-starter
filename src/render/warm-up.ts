import * as THREE from 'three';

function holdsLight(object: THREE.Object3D): boolean {
  return object instanceof THREE.Light || object.children.some(holdsLight);
}

export function showEverything(scene: THREE.Object3D): () => void {
  const undo: (() => void)[] = [];
  const show = (object: THREE.Object3D): void => {
    const { visible } = object;
    if (!visible) {
      if (object.parent === scene || holdsLight(object)) return;
      object.visible = true;
      undo.push(() => { object.visible = visible; });
    }
    if (object.frustumCulled) {
      object.frustumCulled = false;
      undo.push(() => { object.frustumCulled = true; });
    }
    if (object instanceof THREE.InstancedMesh && object.count === 0 && object.instanceMatrix.count > 0) {
      object.count = 1;
      undo.push(() => { object.count = 0; });
    }
    object.children.forEach(show);
  };
  scene.children.forEach(show);
  return () => { for (const step of undo) step(); };
}
