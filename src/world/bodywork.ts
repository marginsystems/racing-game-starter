import * as THREE from 'three';

export function bodyworkSwitch(car: THREE.Object3D, staysLit: readonly THREE.Object3D[]): (shown: boolean) => void {
  const parts: { readonly mesh: THREE.Mesh; mask: number }[] = [];
  car.traverse((mesh) => {
    if (mesh instanceof THREE.Mesh && !staysLit.includes(mesh)) parts.push({ mesh, mask: mesh.layers.mask });
  });
  let current = true;
  return (shown) => {
    if (shown === current) return;
    current = shown;
    for (const part of parts) {
      if (!shown) part.mask = part.mesh.layers.mask;
      part.mesh.layers.mask = shown ? part.mask : 0;
    }
  };
}
