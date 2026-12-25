import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHASSIS, type Chassis, type Panel } from '../../sim/chassis.ts';
import { DT } from '../../sim/clock.ts';
import { clamp } from '../../sim/math.ts';
import { PanelRest, REST, restingRise } from './panel-rest.ts';
import { cutMesh, type Cut, type CutMesh, type CutSection } from './panel-cut.ts';

export type Section = Panel | 'hood' | 'windshield' | 'fixed';
const TRIM = {
  tailEnd: 0.75, edge: 0.745, sill: 0.31, upper: 0.63, sideTop: 0.88,
  hoodMinZ: 1.32, hoodMaxZ: 2, hoodMinY: 0.6, hoodMaxX: 0.46, hoodHingeY: 0.84, hoodHingeZ: 1.32,
  hoodCrushStart: 0.14, hoodMaxPitch: 0.92, hoodLift: 0.08,
  height: 0.39, sag: 0.12, tilt: 0.07, trail: 0.08, flare: 0.26, crease: 0.1, roadClear: 0.03,
  sideHinge: 0.86, sideSag: 0.03, sideFlare: 0.04, sideSwing: 0.42, sideDroop: 0.1, sideTurn: 0.05,
  noseEnd: 0.74, noseTop: 0.9, sideFrom: -1.03, sideTo: -0.29, bars: 10, retreat: 0.3,
  rail: 0x282830, low: 0.235, width: 0.58, railLength: 3.38, crossbar: 1.58, beam: 1.7, brace: 1.54, braceWidth: 1.16,
} as const;

type FrameSection = 'nose' | 'tail' | 'cabin';
export const CRASH_FRAME = 'CrashFrame';

const from = (axis: Cut['axis'], at: number): Cut => ({ axis, at, side: 1 });
const upTo = (axis: Cut['axis'], at: number): Cut => ({ axis, at, side: -1 });

function bodySections(length: number): readonly CutSection<Section>[] {
  const side = [from(1, TRIM.sill), upTo(1, TRIM.sideTop), from(2, TRIM.sideFrom), upTo(2, TRIM.sideTo)];
  return [
    { tag: 'hood', cuts: [from(2, TRIM.hoodMinZ), upTo(2, TRIM.hoodMaxZ), from(1, TRIM.hoodMinY), from(0, -TRIM.hoodMaxX), upTo(0, TRIM.hoodMaxX)] },
    { tag: 'nose', cuts: [from(2, length * TRIM.noseEnd), upTo(1, TRIM.noseTop)] },
    { tag: 'tail', cuts: [upTo(2, -length * TRIM.tailEnd), upTo(1, TRIM.upper)] },
    { tag: 'left', cuts: [from(0, TRIM.edge), ...side] },
    { tag: 'right', cuts: [upTo(0, -TRIM.edge), ...side] },
  ];
}
const WINDSHIELD: readonly CutSection<Section>[] = [{ tag: 'windshield', cuts: [from(2, 0), from(0, -0.76), upTo(0, 0.76)] }];

const materialName = (mesh: THREE.Mesh): string => (Array.isArray(mesh.material) ? mesh.material[0]?.name : mesh.material.name) ?? '';

export function frameGeometry(section: FrameSection): THREE.BufferGeometry {
  const bars: THREE.BufferGeometry[] = [];
  const { bars: cuts } = TRIM;
  if (section === 'cabin') for (const s of [-1, 1]) {
    bars.push(new THREE.BoxGeometry(0.106, 0.121, TRIM.railLength, 1, 1, cuts).translate(s * TRIM.width, TRIM.low, 0));
    bars.push(new THREE.BoxGeometry(1.48, 0.096, 0.178, cuts, 1, 1).translate(0, TRIM.low, s * 1.23));
    bars.push(new THREE.BoxGeometry(0.092, 0.138, 2.08, 1, 1, cuts).translate(s * 0.786, 0.335, 0));
  } else {
    const s = section === 'nose' ? 1 : -1;
    bars.push(new THREE.BoxGeometry(TRIM.crossbar, 0.132, 0.128, cuts, 1, 1).translate(0, 0.346, s * TRIM.beam));
    bars.push(new THREE.BoxGeometry(TRIM.braceWidth, 0.175, 0.065, cuts, 1, 1).translate(0, 0.509, s * TRIM.brace));
  }
  const geometry = mergeGeometries(bars);
  for (const bar of bars) bar.dispose();
  return geometry;
}

function crashFrame(): { section: FrameSection; mesh: THREE.Mesh }[] {
  const steel = new THREE.MeshStandardMaterial({ name: CRASH_FRAME, color: TRIM.rail, roughness: 0.57, metalness: 0.62 });
  return (['nose', 'tail', 'cabin'] as const).map((section) => {
    const mesh = new THREE.Mesh(frameGeometry(section), steel);
    mesh.visible = mesh.matrixAutoUpdate = false;
    return { section, mesh };
  });
}

export const splitBody = (geometry: THREE.BufferGeometry, glass: boolean, length: number, cowl = false): CutMesh<Section> =>
  cutMesh(geometry, glass ? WINDSHIELD : bodySections(length).filter(({ tag }) => !cowl || tag !== 'hood'), 'fixed');

function bendFrame(frames: readonly { section: FrameSection; mesh: THREE.Mesh }[], crush: Chassis['crush']): void {
  const nose = crush.nose * TRIM.retreat, tail = crush.tail * TRIM.retreat;
  for (const { section, mesh } of frames) {
    if (section === 'cabin') mesh.matrix.makeScale(1, 1, 1 - (nose + tail) / TRIM.railLength).setPosition(0, 0, (tail - nose) / 2);
    else mesh.matrix.makeTranslation(0, 0, section === 'nose' ? -nose : tail);
    mesh.matrixWorldNeedsUpdate = true;
  }
}

export function panelMotion() {
  const delta = new THREE.Matrix4(), local = new THREE.Matrix4(), atRest = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const centre = new THREE.Vector3(), shifted = new THREE.Vector3(), rotation = new THREE.Quaternion(), euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  return (body: THREE.Matrix4, tag: Section, frame: Chassis | undefined, alpha = 1) => {
    if (!frame || tag === 'fixed') return body;
    if (tag === 'windshield') return frame.glass ? hidden : body;
    if (tag === 'hood') {
      const looseHood = frame.debris.hood;
      if (looseHood) {
        if (looseHood.age >= CHASSIS.debrisLife) return hidden;
        const back = Math.min(looseHood.age, DT * (1 - clamp(alpha, 0, 1)));
        centre.set(0, TRIM.hoodHingeY, TRIM.hoodHingeZ + 0.45);
        shifted.set(
          looseHood.x - looseHood.vx * back,
          looseHood.y - (looseHood.vy ?? 0) * back,
          looseHood.z - looseHood.vz * back,
        );
        rotation.setFromEuler(euler.set(
          (looseHood.pitch ?? 0) - (looseHood.vPitch ?? 0) * back,
          looseHood.yaw - (looseHood.vYaw ?? 0) * back,
          (looseHood.roll ?? 0) - (looseHood.vRoll ?? 0) * back,
          'YXZ',
        ));
        scale.set(1, 1, 1);
        delta.compose(shifted, rotation, scale).multiply(atRest.makeTranslation(-centre.x, -centre.y, -centre.z));
        return delta;
      }
      if (frame.debris.nose) return hidden;
      const noseCrush = frame.crush.nose;
      if (noseCrush <= TRIM.hoodCrushStart) return body;
      const open = clamp((noseCrush - TRIM.hoodCrushStart) / (CHASSIS.release - TRIM.hoodCrushStart), 0, 1);
      centre.set(0, TRIM.hoodHingeY, TRIM.hoodHingeZ);
      shifted.set(0, TRIM.hoodHingeY + open * TRIM.hoodLift, TRIM.hoodHingeZ);
      rotation.setFromEuler(euler.set(-open * TRIM.hoodMaxPitch, 0, open * 0.06));
      scale.set(1, 1, 1 - open * 0.08);
      delta.compose(shifted, rotation, scale).multiply(atRest.makeTranslation(-centre.x, -centre.y, -centre.z));
      return local.multiplyMatrices(body, delta);
    }
    const damage = frame.crush[tag];
    if (!damage) return body;
    const side = tag === 'left' || tag === 'right', sign = tag === 'left' || tag === 'nose' ? 1 : -1;
    const d = clamp((damage - CHASSIS.drag) / (CHASSIS.release - CHASSIS.drag), 0, 1);
    const anchor = frame.kind === 'supercar' ? 2.05 : 2.22;
    const loose = frame.debris[tag];
    centre.set(side ? sign * 0.86 : 0, side ? (loose ? 0.58 : TRIM.sideHinge) : TRIM.height, side ? -0.66 : sign * anchor);
    if (loose) {
      if (loose.age >= CHASSIS.debrisLife) return hidden;
      const back = Math.min(loose.age, DT * (1 - clamp(alpha, 0, 1)));
      shifted.set(
        loose.x - loose.vx * back,
        loose.y - (loose.vy ?? 0) * back,
        loose.z - loose.vz * back,
      );
      const has3d = loose.pitch !== undefined || loose.roll !== undefined || loose.vy !== undefined;
      rotation.setFromEuler(euler.set(
        has3d ? (loose.pitch ?? 0) - (loose.vPitch ?? 0) * back : 0,
        loose.yaw - (has3d ? (loose.vYaw ?? 0) : sign * CHASSIS.debrisTurn) * back,
        has3d ? (loose.roll ?? 0) - (loose.vRoll ?? 0) * back : (side ? Math.PI * 0.5 : 0),
        'YXZ',
      ));
      scale.set(1, 1, 1);
    } else {
      shifted.copy(centre);
      shifted.y -= d * (side ? TRIM.sideSag : TRIM.sag);
      if (side) shifted.x += sign * (TRIM.sideFlare * d - TRIM.crease * damage);
      else shifted.z += sign * (TRIM.flare * d - CHASSIS.buckleTravel * damage) - d * TRIM.trail;
      if (side) euler.set(-d * TRIM.sideDroop, d * sign * TRIM.sideTurn, sign * d * TRIM.sideSwing);
      else euler.set(damage * sign * 0.22, d * sign * 0.17, sign * d * TRIM.tilt);
      rotation.setFromEuler(euler);
      scale.set(1 - (side ? damage * 0.16 : 0), 1, 1 - (side ? 0 : damage * 0.34));
    }
    delta.compose(shifted, rotation, scale).multiply(atRest.makeTranslation(-centre.x, -centre.y, -centre.z));
    return loose ? delta : local.multiplyMatrices(body, delta);
  };
}

export function isChassisArticulated(frame: Chassis | undefined): boolean {
  if (!frame) return false;
  if (frame.glass) return true;
  const { crush, debris } = frame;
  return crush.nose > 0 || crush.tail > 0 || crush.left > 0 || crush.right > 0
    || Boolean(debris.nose || debris.tail || debris.left || debris.right || debris.hood);
}

export const frontWrecked = (frame: Chassis | undefined): boolean => frame !== undefined && (frame.crush.nose > TRIM.hoodCrushStart || Boolean(frame.debris.nose || frame.debris.hood));

export function articulateBody(body: THREE.Object3D, bodyLength = 2.27, stand: THREE.Object3D = body) {
  const pieces: { tag: Section; mesh: THREE.Mesh }[] = [], frames = crashFrame();
  const intactGroup = new THREE.Group();
  intactGroup.name = 'IntactBody';
  const splitGroup = new THREE.Group();
  splitGroup.name = 'SplitBody';
  splitGroup.visible = false;
  const originals: THREE.Mesh[] = [];
  body.traverse((child) => { if (child instanceof THREE.Mesh) originals.push(child); });
  for (const child of originals) if (child.parent !== body) body.attach(child);
  body.add(intactGroup, splitGroup, ...frames.map(({ mesh }) => mesh));
  for (const child of originals) {
    if (child.name === 'HoodSkin') {
      child.matrixAutoUpdate = false;
      pieces.push({ tag: 'hood', mesh: child });
      continue;
    }
    const cut = splitBody(child.geometry, materialName(child) === 'Glass', bodyLength, materialName(child) === 'PanelGap'), [only] = cut.pieces;
    if (cut.pieces.length === 1 && only) {
      if (only.tag !== 'fixed') { child.matrixAutoUpdate = false; pieces.push({ tag: only.tag, mesh: child }); }
      continue;
    }
    child.geometry = cut.whole;
    intactGroup.add(child);
    for (const { tag, geometry: part } of cut.pieces) {
      const mesh = child.clone(false);
      mesh.geometry = part;
      splitGroup.add(mesh);
      if (tag !== 'fixed') { mesh.matrixAutoUpdate = false; pieces.push({ tag, mesh }); }
    }
  }
  const sections = [...new Set(pieces.map(({ tag }) => tag))].map((tag) => {
    const meshes = pieces.filter((piece) => piece.tag === tag).map(({ mesh }) => mesh);
    return { tag, meshes, rest: new PanelRest(meshes) };
  });
  const motion = panelMotion(), inverse = new THREE.Matrix4(), identity = new THREE.Matrix4(), seat = new THREE.Matrix4();
  const pose = new THREE.Matrix4(), shift = new THREE.Matrix4(), onRoad = new THREE.Matrix4();
  const place = (tag: Section, rest: PanelRest, frame: Chassis | undefined, alpha: number, road: number): THREE.Matrix4 => {
    pose.copy(motion(identity, tag, frame, alpha));
    if (!frame || tag === 'windshield' || tag === 'fixed') return pose;
    const loose = frame.debris[tag];
    if (loose) {
      if (loose.age >= CHASSIS.debrisLife) return pose;
      const drop = loose.y - (loose.groundY ?? 0) - CHASSIS.debrisGroundClear;
      if (drop < REST.reach) pose.premultiply(shift.makeTranslation(0, restingRise(drop, CHASSIS.debrisGroundClear, rest.lowest(pose) - loose.y), 0));
      return pose.premultiply(inverse);
    }
    if (tag === 'hood' || !frame.crush[tag]) return pose;
    const rise = Math.max(0, road + TRIM.roadClear - rest.lowest(onRoad.multiplyMatrices(seat, pose))), { elements } = seat;
    return rise > 0 ? pose.premultiply(shift.makeTranslation((elements[1] ?? 0) * rise, (elements[5] ?? 0) * rise, (elements[9] ?? 0) * rise)) : pose;
  };
  let displaced = false;
  return (frame: Chassis | undefined, alpha = 1, road = 0) => {
    const active = isChassisArticulated(frame);
    intactGroup.visible = !active;
    splitGroup.visible = active;
    for (const { mesh } of frames) mesh.visible = active;
    if (!active && !displaced) return;
    displaced = active;
    if (frame) bendFrame(frames, frame.crush);
    body.updateWorldMatrix(true, false);
    inverse.copy(body.matrixWorld).invert();
    seat.copy(stand.matrixWorld).invert().multiply(body.matrixWorld);
    for (const { tag, meshes, rest } of sections) {
      const placed = place(tag, rest, frame, alpha, road);
      for (const mesh of meshes) {
        mesh.matrix.copy(placed);
        mesh.matrixWorldNeedsUpdate = true;
      }
    }
  };
}
