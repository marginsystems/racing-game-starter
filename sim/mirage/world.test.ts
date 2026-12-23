import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATION } from './course.ts';
import { duskShare, nightPhase, nightShare, PLATE_WAVE, tilePhase, TRAIN_WAVE, TURN, tunnelShelter, WAVES, worldAt } from './world.ts';

test('the lap starts and ends in the same daylight', () => {
  assert.deepEqual(worldAt(0), { station: 0, night: 0, dusk: 0, shelter: 0 });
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

test('the train falls apart behind the car and never under its wheels', () => {
  for (let station = TRAIN_WAVE.trigger; station < STATION.roofTo; station += 1) assert.equal(tilePhase(TRAIN_WAVE, station, station - 4), 0);
  assert.equal(tilePhase(TRAIN_WAVE, STATION.shoreFrom, STATION.roofTo), 1);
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
