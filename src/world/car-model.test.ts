import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LIVERY_IDS } from './car-livery.ts';
import { CAR_LOOK, CAR_PAINTS, shouldTriggerBackfire } from './car-model.ts';
import { EXHAUST_OUTLET_NAMES } from './exhaust-backfire.ts';

const glb = readFileSync(new URL('../../public/models/strada.glb', import.meta.url));
const { nodes, scenes, materials }: {
  nodes: { name: string; children?: number[]; translation?: number[] }[];
  scenes: { nodes: number[] }[];
  meshes: { primitives: { material: number }[] }[];
  materials: { name: string; emissiveTexture?: object; pbrMetallicRoughness?: { baseColorTexture?: object; metallicRoughnessTexture?: object } }[];
} = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));

test('the shipped widebody provides both exhaust outlet markers', () => {
  const rootNames = scenes[0]?.nodes.map((index) => nodes[index]?.name);
  for (const name of EXHAUST_OUTLET_NAMES) assert.ok(rootNames?.includes(name), name);
});

test('the Strada has independent wheel pivots, a wider rear track and larger rears', () => {
  const pivots = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'].map(name => {
    const pivot = nodes.find(node => node.name === name);
    assert.ok(pivot?.children?.some(i => nodes[i]?.name === name + '_Spin'));
    assert.ok(pivot?.translation);
    return pivot.translation;
  });
  const [front, rear] = [pivots[1], pivots[3]];
  assert.ok(front && rear);
  assert.ok(Number(rear[0]) > Number(front[0]));
  assert.ok(Number(rear[1]) > Number(front[1]));
  assert.ok(Math.abs(Number(front[2]) - Number(rear[2]) - 2.65) < 0.001);
  assert.ok(materials.some(m => m.name === 'Glass'));
  assert.equal(nodes.some(node => node.name === 'HatchPivot'), false);
});

test('shouldTriggerBackfire fires on high-speed throttle upshifts and high-RPM throttle lifts only', () => {
  assert.equal(shouldTriggerBackfire(2, 1, 0.9, 0.9, 0.8, CAR_LOOK.backfireMinSpeed + 6), true);
  assert.equal(shouldTriggerBackfire(2, 1, 0.2, 0.2, 0.8, CAR_LOOK.backfireMinSpeed + 6), false);
  assert.equal(shouldTriggerBackfire(2, 1, 0.9, 0.9, 0.8, CAR_LOOK.backfireMinSpeed - 2), false);
  assert.equal(shouldTriggerBackfire(3, 3, 0.05, 0.9, CAR_LOOK.backfireLiftRpm + 0.1, CAR_LOOK.backfireMinSpeed + 8), true);
  assert.equal(shouldTriggerBackfire(3, 3, 0.05, 0.9, CAR_LOOK.backfireLiftRpm - 0.2, CAR_LOOK.backfireMinSpeed + 8), false);
  assert.equal(shouldTriggerBackfire(3, 3, 0.8, 0.8, 0.9, CAR_LOOK.backfireMinSpeed + 8), false);
});

test('every finish on the car has a colour and a roughness map', () => {
  for (const material of materials) {
    assert.ok(material.pbrMetallicRoughness?.baseColorTexture, material.name);
    assert.ok(material.pbrMetallicRoughness.metallicRoughnessTexture, material.name);
  }
});

test('the widebody retains the credited donor, intact hood, four rim sets and a glazed V10', () => {
  const doc = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  assert.match(doc.asset.copyright,/SDC PERFORMANCE/);
  assert.match(doc.asset.copyright,/creativecommons.org\/licenses\/by\/4.0/);
  assert.ok(nodes.some(n => n.name === 'Powertrain'));
  assert.ok(nodes.some(n => n.name === 'HoodSkin'));
  assert.ok(materials.some(m => m.name === 'EngineGlass'));
  for (const wheel of nodes.filter(n => n.name.endsWith('_Spin'))) {
    assert.ok(wheel.children?.some(i => nodes[i]?.name.startsWith('Forging')));
  }
  for (const outlet of nodes.filter(n => n.name.startsWith('Exhaust'))) {
    assert.ok(outlet.translation && Math.abs(Number(outlet.translation[0]))<0.12 && Number(outlet.translation[2]) < -2);
  }
});

const doc: {
  nodes: { name: string; mesh?: number; translation?: number[] }[];
  meshes: { primitives: { material: number; attributes: Record<string, number> }[] }[];
  materials: { name: string }[];
  accessors: { min: number[]; max: number[] }[];
} = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));

const REAR = { clearance: 0.115, tipDiameter: [0.095, 0.11], boreDepth: 0.15, tail: -2.2 } as const;

function rearPart(name: string) {
  const primitive = doc.meshes[doc.nodes.find((node) => node.name === name)?.mesh ?? -1]?.primitives[0];
  assert.ok(primitive, name);
  const bounds = doc.accessors[primitive.attributes['POSITION'] ?? -1];
  assert.ok(bounds, name);
  const [minX = 0, minY = 0, minZ = 0] = bounds.min, [maxX = 0, maxY = 0, maxZ = 0] = bounds.max;
  return { primitive, minX, minY, minZ, maxX, maxY, maxZ };
}

test('the rear end carries its lamps, tips, housing and diffuser as separate shaded parts', () => {
  const finishes: Readonly<Record<string, string>> = {
    TailPipes: 'TipMetal', TipHousing: 'TipHousing', TipVoids: 'Soot', TailFrame: 'Bumper', Diffuser: 'Undertray', TailBlades: 'Slat', TailVoids: 'PanelGap',
    TailShell: 'Shell', TailLip: 'Accent', TailCores: 'TailCore', BrakeLights: 'BrakeLens', LampPods: 'LampHousing', TowHook: 'Caliper',
  };
  for (const [name, finish] of Object.entries(finishes)) {
    const { primitive } = rearPart(name);
    assert.equal(doc.materials[primitive.material]?.name, finish, name);
    assert.ok('_AO' in primitive.attributes, name);
  }
});

test('the car has no number plate, plate lamp or lettering for one', () => {
  for (const { name } of [...doc.nodes, ...doc.materials]) assert.doesNotMatch(name, /plate|^RL\b/i);
});

test('two round tips sit side by side inside the centred housing, with a deep bore', () => {
  const pipes = rearPart('TailPipes'), housing = rearPart('TipHousing'), voids = rearPart('TipVoids');
  const outlet = doc.nodes.find(({ name }) => name === 'ExhaustR')?.translation;
  assert.ok(outlet);
  const [x = 0, y = 0, z = 0] = outlet;
  const mirror = doc.nodes.find(({ name }) => name === 'ExhaustL')?.translation;
  assert.deepEqual(mirror, [-x, y, z]);
  const [least, most] = REAR.tipDiameter;
  const across = (pipes.maxX - x) * 2;
  assert.ok(across > least && across < most, `${across}`);
  assert.ok(housing.minX < pipes.minX && housing.maxX > pipes.maxX && housing.minY < pipes.minY && housing.maxY > pipes.maxY);
  assert.ok(pipes.minZ > housing.minZ && Math.abs(pipes.minZ - z) < 0.002);
  assert.ok(voids.maxZ - z > REAR.boreDepth);
});

test('the diffuser kicks up to the bumper and clears the road', () => {
  const tray = rearPart('Diffuser'), hook = rearPart('TowHook'), frame = rearPart('TailFrame');
  for (const part of [tray, hook, frame]) {
    assert.ok(part.minY > REAR.clearance);
    assert.ok(part.minZ > REAR.tail);
  }
  assert.ok(tray.maxY - tray.minY > 0.15);
});

test('every paint has its own id and name, and every livery can be picked', () => {
  assert.equal(new Set(CAR_PAINTS.map(({ id }) => id)).size, CAR_PAINTS.length);
  assert.equal(new Set(CAR_PAINTS.map(({ name }) => name)).size, CAR_PAINTS.length);
  assert.ok(LIVERY_IDS.every((id) => CAR_PAINTS.some(({ livery }) => livery === id)));
});
