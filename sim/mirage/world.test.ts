import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATION } from './course.ts';
import { SKY_NAMES } from '../../game-settings.mjs';
import { coastTime, duskShare, nightPhase, nightShare, PLATE_WAVE, tilePhase, TURN, tunnelShelter, WAVES, worldAt } from './world.ts';

test('the lap starts and ends in the same daylight', () => {
  assert.deepEqual(worldAt(0), { station: 0, night: 0, dusk: 0, shelter: 0, gallery: 0 });
  assert.deepEqual({ ...worldAt(2590), station: 0 }, worldAt(0));
});

test('each wave runs ahead of the car and turns every tile exactly once', () => {
  for (const wave of Object.values(WAVES)) {
    for (const ahead of [10, 60, 110]) {
      let last = 0;
      for (let station = wave.trigger - 5; station < wave.until; station += 1) {
        const phase = tilePhase(wave, station, wave.from + ahead);
        assert.ok(phase >= last);
        last = phase;
      }
      assert.equal(last, 1);
      assert.equal(tilePhase(wave, wave.trigger - 1, wave.from + ahead), 0);
    }
  }
});

test('a tile is already moving when the car reaches it, and the farther one is still waiting', () => {
  const at = WAVES.tunnel.trigger + 30;
  assert.ok(tilePhase(WAVES.tunnel, at, at) > 0);
  assert.equal(tilePhase(WAVES.tunnel, at, at + 140), 0);
});

test('the world is day, then dusk behind the tunnel, then night, then day again', () => {
  assert.equal(nightShare(500), 0);
  assert.equal(duskShare(STATION.tunnelTo), 1);
  assert.ok(tunnelShelter(520) > 0.99 && tunnelShelter(300) === 0);
  assert.equal(nightShare(1000), 1);
  assert.equal(nightPhase(1000, 760), 1);
  assert.equal(nightShare(STATION.shoreFrom), 0);
  assert.equal(nightPhase(STATION.shoreFrom + 60, 1700), 0);
});

test('every road plate has folded away before the car reaches it', () => {
  for (let tile = STATION.plateFrom; tile < STATION.plateTo; tile += 1) assert.equal(tilePhase(PLATE_WAVE, tile - 5, tile, 20), 1);
});

test('dusk becomes day only while every tile and the sky are fully night', () => {
  for (let station = TURN.duskFadeFrom; station <= TURN.duskFadeTo; station += 2) {
    assert.equal(nightShare(station), 1);
    for (let tile = 0; tile < 2595; tile += 5) assert.equal(nightPhase(station, tile, 20), 1, `${station} ${tile}`);
  }
  assert.equal(duskShare(TURN.duskFadeTo), 0);
  assert.ok(TURN.duskFadeTo < WAVES.dissolve.trigger);
});

test('no wall tile ahead of the car jumps between day and night', () => {
  const lap = 2595, ahead = lap + STATION.tunnelFrom;
  for (let tile = 7; tile < ahead; tile += 7) {
    let last = nightPhase(0, tile, 20);
    for (let station = 1; station <= Math.min(tile, lap); station += 1) {
      const now = nightPhase(station, tile, 20);
      assert.ok(Math.abs(now - last) < 0.05, `tile ${tile} at ${station}`);
      last = now;
    }
    if (tile > lap) assert.equal(last, 0);
  }
});

test('no part of the world jumps between two metres of road', () => {
  let last = worldAt(0);
  for (let station = 1; station < 2595; station += 1) {
    const now = worldAt(station);
    for (const part of ['night', 'dusk', 'shelter'] as const) assert.ok(Math.abs(now[part] - last[part]) < 0.05, `${part} at ${station}`);
    last = now;
  }
});

test('a chosen light holds for the whole lap, and nothing turns on the way', () => {
  for (const light of SKY_NAMES.filter((name) => name !== 'day-to-night')) {
    const time = coastTime(light), start = time.at(0), city = light === 'night' ? 1 : 0;
    assert.deepEqual([time.changes, time.city], [false, light === 'night']);
    for (let station = 0; station < 2595; station += 5) {
      const now = time.at(station);
      assert.deepEqual([now.night, now.dusk, now.gallery], [start.night, start.dusk, 0], `${light} at ${station}`);
      assert.equal(now.shelter, tunnelShelter(station));
      for (let tile = 0; tile < 2595; tile += 40) {
        assert.equal(nightPhase(station, tile, 20, time.waves), city, `${light}: ${tile} seen from ${station}`);
        assert.equal(tilePhase(time.waves.tunnel, station, tile), 0);
        assert.equal(tilePhase(time.waves.plates, station, tile), 0);
      }
    }
  }
  assert.deepEqual(['sunrise', 'day', 'sunset', 'night'].map((light) => { const { night, dusk } = coastTime(light as 'day').at(500); return [night, dusk]; }), [[0, 1], [0, 0], [0, 1], [1, 0]]);
});

test('the lap from day to night is the one the coast always had', () => {
  const time = coastTime('day-to-night');
  assert.deepEqual([time.changes, time.city], [true, true]);
  for (let station = 0; station < 2595; station += 15) {
    assert.deepEqual(time.at(station), worldAt(station));
    for (let tile = 0; tile < 2595; tile += 90) assert.equal(nightPhase(station, tile, 20, time.waves), nightPhase(station, tile, 20));
  }
  assert.deepEqual([time.waves.tunnel, time.waves.plates], [WAVES.tunnel, PLATE_WAVE]);
});
