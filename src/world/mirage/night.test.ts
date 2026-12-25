import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIRAGE_COAST } from '../../../sim/mirage/course.ts';
import { STRETCHES } from '../../../sim/mirage/change.ts';
import { nightPhase } from '../../../sim/mirage/world.ts';
import { buildTrack } from '../../../sim/track.ts';
import { NIGHT, planNight, type Hanging } from './night.ts';
import { MOTION, partPhase, poseTile, type Tile, type TilePose } from './tiles.ts';

const plan = planNight(buildTrack(MIRAGE_COAST)), CARRIED: readonly (readonly [string, Hanging, number])[] = [['quay', plan.quay, NIGHT.beam.every], ['street', plan.street, 1], ...plan.signs.map((sign, i) => [`sign ${i}`, sign, 1] as const)];
const [, change, bridge] = STRETCHES;
if (!change || !bridge) throw new Error('no change to night');

const pose = (tile: Tile, station: number): TilePose => poseTile(tile.part?.motion ?? 'rise', partPhase(tile.part, nightPhase(station, tile.station, tile.delay)), tile, { across: 0, up: 0, roll: 0, pitch: 0, scale: 1, width: 1 });
const shows = (tile: Tile, station: number): boolean => pose(tile, station).scale > MOTION.gone;
const isPost = (tile: Tile): boolean => tile.part === NIGHT.parts.post;

test('nothing that hangs on a post is in the air without it, on the way in and on the way out', () => {
  for (const [name, { frame, lamps }, reach] of CARRIED) {
    const posts = frame.filter(isPost), arms = frame.filter((tile) => !isPost(tile));
    assert.ok(posts.length > 0 && arms.length > 0 && lamps.length > 0, name);
    for (const { from, to } of [change, bridge]) for (let station = from; station <= to; station += 3) for (const hung of [...arms, ...lamps]) {
      if (!shows(hung, station)) continue;
      const own = posts.filter((post) => post.station === hung.station), carriers = own.length > 0 ? own : posts.filter((post) => Math.abs(post.station - hung.station) <= reach);
      assert.ok(carriers.length > 0, `${name} ${hung.station}`);
      for (const post of carriers) assert.ok(shows(post, station) && Math.abs(pose(post, station).up) < 0.001, `${name} at ${station}: ${hung.station} without ${post.station}`);
    }
  }
});

test('a lamp or a sign comes after the arm or the beam that holds it', () => {
  for (const [name, { frame, lamps }] of CARRIED) for (let station = change.from; station <= change.to; station += 3) for (const lamp of lamps) {
    if (!shows(lamp, station)) continue;
    for (const arm of frame) if (!isPost(arm) && Math.abs(arm.station - lamp.station) <= arm.size[2] / 2 + 0.5) assert.ok(pose(arm, station).scale > 0.99, `${name} at ${station}: ${lamp.station}`);
  }
});

test('no piece of the night comes in from above its own place', () => {
  const size = [1, 1, 1] as const;
  for (const motion of ['rise', 'stand', 'grow'] as const) for (const seed of [0, 0.39, 0.41, 1]) for (let i = 0; i <= 200; i++) {
    const { up } = poseTile(motion, i / 200, { side: 1, seed, size }, { across: 0, up: 0, roll: 0, pitch: 0, scale: 1, width: 1 });
    assert.ok(up < 0.4, `${motion} ${seed} ${i}: ${up}`);
  }
});

test('the concrete along the quay keeps the order that its baked light was made for', () => {
  const { frame } = plan.quay, first = frame.findIndex(isPost), beams = frame.slice(0, first), feet = frame.slice(first);
  assert.equal(beams.length % 2, 0);
  assert.equal(feet.length % 3, 0);
  assert.ok(beams.every(({ size }, i) => size[0] === (i % 2 === 0 ? NIGHT.beam.width : NIGHT.beam.width + 0.5)));
  assert.ok(feet.every(({ size }, i) => size[0] === [1.3, 3, 3.6][i % 3]));
  for (const row of [beams, feet]) assert.ok(row.every(({ station }, i) => station >= (row[i - 1]?.station ?? 0)));
});
