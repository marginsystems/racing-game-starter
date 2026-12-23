import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MIRAGE_COAST, STATION } from '../sim/mirage/course.ts';
import { buildTrack } from '../sim/track.ts';
import { DRESS, HOUSE_ROW, PLANT_ROW, POLE_ROW, ROCK_ROW, type DressNote } from '../src/world/mirage/dress.ts';
import { coarseLocator } from '../src/world/mirage/ground-plan.ts';
import type { KitNote } from '../src/world/mirage/kit.ts';
import { LAND_LOOK, type LandNote } from '../src/world/mirage/land.ts';
import { openPack, type Pack } from '../src/world/mirage/pack.ts';
import { PROBES, probeBytes } from '../src/world/mirage/probes.ts';

const KITS = ['flora', 'scans', 'rocks', 'houses', 'poles'], LEVELS = ['near', 'mid', 'far', 'speck'], ROAD_HALF = 10.4, STEP = 1.5, NEEDLE = 60;

const unpacked = (path: string): Buffer => gunzipSync(readFileSync(`public/${path}`));

await MeshoptDecoder.ready;
function open<Note>(path: string): Pack<Note> {
  return openPack<Note>(Uint8Array.from(unpacked(path)).buffer, MeshoptDecoder);
}

const dress = open<DressNote>(DRESS.file), track = buildTrack(MIRAGE_COAST), locate = coarseLocator(track);
const rowsOf = (name: string, wide: number): number[][] => {
  const values = [...dress.part(name)];
  assert.equal(values.length % wide, 0);
  return Array.from({ length: values.length / wide }, (_, row) => values.slice(row * wide, row * wide + wide));
};
const groups = { rocks: rowsOf('rocks', Object.keys(ROCK_ROW).length), plants: rowsOf('plants', Object.keys(PLANT_ROW).length), houses: rowsOf('houses', Object.keys(HOUSE_ROW).length), poles: rowsOf('poles', Object.keys(POLE_ROW).length) };

test('every rock, plant, house and pole names a real piece and stands at a real place', () => {
  for (const [name, rows] of Object.entries(groups)) {
    const names = dress.note[name as keyof typeof groups];
    assert.ok(rows.length > 20, name);
    for (const row of rows) {
      assert.ok(names[row[0] ?? -1], `${name} has no piece ${row[0]}`);
      assert.ok(row.every(Number.isFinite), name);
    }
  }
});

test('no single point of the land stands out like a needle', () => {
  const land = open<LandNote>(LAND_LOOK.file), points = land.part('vertices'), triangles = land.part('triangles'), { note } = land;
  const least = new Float32Array(points.length / 4).fill(Infinity), most = new Float32Array(points.length / 4).fill(-Infinity);
  const height = (point: number): number => note.low + (points[point * 4 + 1] ?? 0) / 65535 * (note.high - note.low);
  for (let i = 0; i < triangles.length; i += 3) {
    const corners = [triangles[i] ?? 0, triangles[i + 1] ?? 0, triangles[i + 2] ?? 0];
    for (const point of corners) for (const other of corners) {
      if (point === other) continue;
      const rise = height(point) - height(other);
      least[point] = Math.min(least[point] ?? Infinity, rise);
      most[point] = Math.max(most[point] ?? -Infinity, rise);
    }
  }
  for (let point = 0; point < least.length; point++) assert.ok((least[point] ?? 0) < NEEDLE || !Number.isFinite(least[point]), `point ${point} stands ${least[point]} m above everything around it`);
  for (let point = 0; point < most.length; point++) assert.ok((most[point] ?? 0) > -NEEDLE || !Number.isFinite(most[point]), `point ${point} lies ${most[point]} m below everything around it`);
});

test('nothing grows or stands on the road', () => {
  for (const [name, rows] of Object.entries(groups)) for (const row of rows) {
    const [x = 0, , z = 0] = row.slice(1), at = locate(x, z);
    if (at.station > STATION.tunnelFrom && at.station < STATION.tunnelTo) continue;
    assert.ok(Math.abs(at.lateral) > ROAD_HALF - STEP, `${name} at ${at.station.toFixed(0)}, ${at.lateral.toFixed(1)} m`);
  }
});

test('each model gets lighter with distance and points only at its own corners', () => {
  for (const folder of KITS) for (const file of readdirSync(`public/mirage/${folder}`).filter((name) => name.endsWith('.bin'))) {
    const kit = open<KitNote>(`mirage/${folder}/${file}`), triangles = new Map<string, number>();
    kit.note.pieces.forEach((piece, i) => {
      const index = kit.part(`${i}i`), corners = kit.part(`${i}p`).length / 4;
      assert.ok(index.length > 0 && index.length % 3 === 0, piece.name);
      assert.ok(index.every((corner) => corner < corners), piece.name);
      triangles.set(piece.name, (triangles.get(piece.name) ?? 0) + index.length / 3);
    });
    for (const [name, count] of triangles) {
      const level = LEVELS.findIndex((end) => name.endsWith(`-${end}`)), next = triangles.get(name.replace(/-[a-z]+$/, `-${LEVELS[level + 1]}`));
      if (level >= 0 && next !== undefined) assert.ok(next <= count, `${file} ${name}`);
    }
  }
});

test('the baked probes fill the whole grid', () => {
  assert.equal(unpacked(PROBES.file).length, probeBytes());
});

test('every baked file is packed, so it is small on any host', () => {
  const files = readdirSync('public', { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.bin'));
  assert.ok(files.length > 20);
  for (const name of files) assert.equal(readFileSync(`public/${name}`).readUInt16BE(0), 0x1f8b, `public/${name} is not packed: gzip -9 it and keep its name`);
});
