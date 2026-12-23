import type * as THREE from 'three';

interface ReflectiveFinish {
  readonly material: THREE.MeshStandardMaterial;
  readonly strength: number;
}

interface VehicleReflections {
  setEnvironmentLight(intensity: number): void;
  setReflectionProbe(texture: THREE.Texture | null): void;
}

export function vehicleReflections(finishes: readonly ReflectiveFinish[]): VehicleReflections {
  let probe: THREE.Texture | null = null;
  let sceneIntensity = 1;

  const refresh = (): void => {
    for (const { material, strength } of finishes) {
      if (material.envMap !== probe) {
        material.envMap = probe;
        material.needsUpdate = true;
      }
      material.envMapIntensity = (probe ? 1 : sceneIntensity) * strength;
    }
  };

  return {
    setEnvironmentLight(intensity) {
      if (intensity === sceneIntensity) return;
      sceneIntensity = intensity;
      refresh();
    },
    setReflectionProbe(texture) {
      if (texture === probe) return;
      probe = texture;
      refresh();
    },
  };
}
