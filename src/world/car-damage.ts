import type { Chassis } from '../../sim/chassis.ts';
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { partsOf } from './mesh-parts.ts';

export const DAMAGE = {
  maxDent: 0.34,
  wellBent: 0.15,
  skinShare: 0.84,
  repairRate: 7,
  repairedWithin: 0.002,
  halfWidth: 0.85,
  halfLength: 2.16,
  foldsPerMetre: 4,
  paneGives: 0.07,
  sideWindowFrom: 0.6,
  probe: 0.02,
  crash: { radius: 1.35, depthPerStrength: 0.011, minDepth: 0.03, maxDepth: 0.2, base: 0.45, crease: 1.1, sag: 0.25 },
  bullet: { radius: 0.44, depthPerStrength: 0.00095, minDepth: 0.014, maxDepth: 0.058, base: 0.55, crease: 0.9, sag: 0.16 },
} as const;

const BACKING = new Set(['Trim', 'PanelGap', 'Graphite', 'Mesh', 'CrashFrame', 'Cabin']);

type Blow = typeof DAMAGE.crash | typeof DAMAGE.bullet;

interface Panel {
  readonly position: THREE.BufferAttribute;
  readonly normal: THREE.BufferAttribute;
  readonly rest: Float32Array;
  readonly restNormal: Float32Array;
  readonly bend: Float32Array;
  readonly share: number;
  readonly panes: readonly (readonly number[])[];
}

const PROBES = 3;

const fold = (x: number, y: number, z: number): number => {
  const f = DAMAGE.foldsPerMetre;
  return 0.5 + 0.5 * Math.sin(f * (x + z * 0.81 + y * 0.57)) * Math.sin(f * (z * 1.3 - x * 0.46 + y * 0.37));
};

const moves = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
const beside = [new THREE.Vector3(), new THREE.Vector3()] as const;

function tangents(nx: number, ny: number, nz: number): typeof beside {
  const [side, up] = beside;
  if (Math.abs(ny) < 0.9) side.set(nz, 0, -nx).normalize();
  else side.set(0, nz, -ny).normalize();
  up.set(ny * side.z - nz * side.y, nz * side.x - nx * side.z, nx * side.y - ny * side.x);
  return beside;
}

export class CarDamage {
  private frame: Chassis | undefined;
  private applied = 0;
  private readonly panels: Panel[] = [];
  private dented = false;
  private repairing = false;
  private left = 1;
  private deepest = 0;

  constructor(...parts: THREE.Object3D[]) {
    const seen = new Set<THREE.BufferAttribute>();
    for (const part of parts) part.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const geometry: THREE.BufferGeometry = child.geometry, position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
      if (!(position instanceof THREE.BufferAttribute) || !(normal instanceof THREE.BufferAttribute) || seen.has(position)) return;
      seen.add(position);
      const material = Array.isArray(child.material) ? child.material[0]?.name : child.material.name;
      for (const attribute of [position, normal]) attribute.setUsage(THREE.DynamicDrawUsage);
      this.panels.push({
        position, normal, rest: Float32Array.from(position.array), restNormal: Float32Array.from(normal.array), bend: new Float32Array(position.count * PROBES * 3),
        share: BACKING.has(material) ? 1 : DAMAGE.skinShare,
        panes: material === 'Glass' ? partsOf(geometry).filter(({ centre }) => Math.abs(centre.x) > DAMAGE.sideWindowFrom).map(({ corners }) => corners) : [],
      });
    });
  }

  get bent(): number {
    return clamp(this.deepest * this.left / DAMAGE.wellBent, 0, 1);
  }

  bind(frame: Chassis | undefined): void {
    if (this.frame !== frame) {
      if (this.dented) this.restore();
      this.frame = frame;
      this.applied = 0;
    }
    if (!frame || frame.hitCount === this.applied) return;
    const pending = frame.hitCount - this.applied;
    if (pending > frame.hits.length && this.dented) this.restore();
    const offset = Math.max(0, frame.hits.length - pending);
    for (let i = offset; i < frame.hits.length; i++) {
      const hit = frame.hits[i];
      if (!hit) continue;
      if (hit.bullet) this.bulletHit(hit.x, hit.z, hit.strength);
      else this.hit(hit.x, hit.z, hit.strength);
    }
    this.applied = frame.hitCount;
  }

  static contact(directionX: number, directionZ: number): { x: number; z: number } {
    const reach = Math.min(DAMAGE.halfWidth / Math.max(Math.abs(directionX), 1e-4), DAMAGE.halfLength / Math.max(Math.abs(directionZ), 1e-4));
    return { x: directionX * reach, z: directionZ * reach };
  }

  hit(directionX: number, directionZ: number, impactSpeed: number): void {
    this.press(CarDamage.contact(directionX, directionZ), directionX, directionZ, impactSpeed, DAMAGE.crash);
  }

  bulletHit(localX: number, localZ: number, damage: number): boolean {
    if (!Number.isFinite(localX) || !Number.isFinite(localZ) || !Number.isFinite(damage) || damage <= 0) return false;
    const x = clamp(localX, -DAMAGE.halfWidth, DAMAGE.halfWidth), z = clamp(localZ, -DAMAGE.halfLength, DAMAGE.halfLength);
    const length = Math.hypot(x, z), off = length > 1e-4;
    return this.press({ x, z }, off ? x / length : 0, off ? z / length : 1, damage, DAMAGE.bullet);
  }

  private press(centre: { x: number; z: number }, wayX: number, wayZ: number, strength: number, blow: Blow): boolean {
    const depth = clamp(strength * blow.depthPerStrength, blow.minDepth, blow.maxDepth), reach = (blow.radius + DAMAGE.probe) ** 2;
    let anyTouched = false;
    for (const panel of this.panels) {
      const { rest, restNormal, bend } = panel;
      let touched = false;
      for (let i = 0; i < panel.position.count; i++) {
        const o = i * 3, x = rest[o] ?? 0, y = rest[o + 1] ?? 0, z = rest[o + 2] ?? 0;
        if ((x - centre.x) ** 2 + (z - centre.z) ** 2 >= reach) continue;
        if (this.repairing) this.stopRepair();
        const [side, up] = tangents(restNormal[o] ?? 0, restNormal[o + 1] ?? 0, restNormal[o + 2] ?? 1);
        for (let p = 0; p < PROBES; p++) {
          const t = p === 1 ? side : up, by = p ? DAMAGE.probe : 0, at = (i * PROBES + p) * 3;
          const px = x + t.x * by, py = y + t.y * by, pz = z + t.z * by;
          const weight = Math.max(0, 1 - Math.sqrt((px - centre.x) ** 2 + (pz - centre.z) ** 2) / blow.radius) ** 2;
          const crease = fold(px, py, pz), push = depth * weight * (blow.base + blow.crease * crease);
          moves[0].set((bend[at] ?? 0) - wayX * push, (bend[at + 1] ?? 0) - push * blow.sag * (1 - crease), (bend[at + 2] ?? 0) - wayZ * push);
          moves[0].clampLength(0, DAMAGE.maxDent).toArray(bend, at);
          this.deepest = Math.max(this.deepest, moves[0].length());
        }
        this.place(panel, i);
        touched = true;
      }
      if (!touched) continue;
      this.breakPanes(panel);
      panel.position.needsUpdate = true;
      panel.normal.needsUpdate = true;
      anyTouched = true;
    }
    this.dented ||= anyTouched;
    return anyTouched;
  }

  private place({ position, normal, rest, restNormal, bend, share }: Panel, i: number): void {
    const o = i * 3;
    for (let p = 0; p < PROBES; p++) {
      moves[p]?.fromArray(bend, (i * PROBES + p) * 3).multiplyScalar(share);
    }
    const [here, along, across] = moves;
    position.setXYZ(i, (rest[o] ?? 0) + here.x, (rest[o + 1] ?? 0) + here.y, (rest[o + 2] ?? 0) + here.z);
    const [side, up] = tangents(restNormal[o] ?? 0, restNormal[o + 1] ?? 0, restNormal[o + 2] ?? 1);
    along.sub(here).addScaledVector(side, DAMAGE.probe);
    across.sub(here).addScaledVector(up, DAMAGE.probe);
    along.cross(across).normalize();
    normal.setXYZ(i, along.x, along.y, along.z);
  }

  private breakPanes({ position, rest, panes }: Panel): void {
    for (const pane of panes) {
      const moved = (i: number): number => Math.hypot(position.getX(i) - (rest[i * 3] ?? 0), position.getY(i) - (rest[i * 3 + 1] ?? 0), position.getZ(i) - (rest[i * 3 + 2] ?? 0));
      if (!pane.some((i) => moved(i) > DAMAGE.paneGives)) continue;
      const [first = 0] = pane, x = rest[first * 3] ?? 0, y = rest[first * 3 + 1] ?? 0, z = rest[first * 3 + 2] ?? 0;
      for (const i of pane) position.setXYZ(i, x, y, z);
    }
  }

  repair(): void {
    this.repairing = this.dented;
  }

  private stopRepair(): void {
    for (const panel of this.panels) {
      const { position, normal, bend } = panel;
      bend.forEach((moved, i) => { bend[i] = moved * this.left; });
      for (let i = 0; i < position.count; i++) if (bend.subarray(i * PROBES * 3, (i + 1) * PROBES * 3).some((moved) => moved !== 0)) this.place(panel, i);
      this.breakPanes(panel);
      position.needsUpdate = normal.needsUpdate = true;
    }
    this.repairing = false;
    this.deepest *= this.left;
    this.left = 1;
  }

  update(dt: number): void {
    if (!this.repairing) return;
    const blend = 1 - Math.exp(-DAMAGE.repairRate * dt);
    this.left *= 1 - blend;
    let furthest = 0;
    for (const { position, normal, rest, restNormal } of this.panels) for (const [attribute, target] of [[position, rest], [normal, restNormal]] as const) {
      const array = attribute.array;
      for (let i = 0; i < array.length; i++) {
        const gap = (target[i] ?? 0) - (array[i] ?? 0);
        if (gap === 0) continue;
        furthest = Math.max(furthest, Math.abs(gap));
        array[i] = (array[i] ?? 0) + gap * blend;
      }
      attribute.needsUpdate = true;
    }
    if (furthest <= DAMAGE.repairedWithin) this.restore();
  }

  private restore(): void {
    for (const { position, normal, rest, restNormal, bend } of this.panels) {
      position.array.set(rest);
      normal.array.set(restNormal);
      position.needsUpdate = normal.needsUpdate = true;
      bend.fill(0);
    }
    this.repairing = false;
    this.left = 1;
    this.deepest = 0;
    this.dented = false;
  }
}
