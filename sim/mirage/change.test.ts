import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHANGE, createChange, stretchAt, STRETCHES } from './change.ts';
import { COURSE_METRES, STATION } from './course.ts';
import { coastTime, nightPhase, tilePhase, TURN, WAVES, worldAt } from './world.ts';

const DT = 1 / 60;
const [TUNNEL, NIGHT, BRIDGE] = STRETCHES;
if (!TUNNEL || !NIGHT || !BRIDGE) throw new Error('three stretches');

function stoppedAt(station: number, seconds: number): number {
  const change = createChange();
  let shown = change.step(station - 200, DT);
  for (let at = station - 200; at < station; at += 60 * DT) shown = change.step(at, DT);
  for (let time = 0; time < seconds; time += DT) shown = change.step(station, DT);
  return shown;
}

test('a car that stops anywhere in the change sees it end within eight seconds and stay so', () => {
  for (const { from, to } of STRETCHES) for (let station = from; station < to; station += 7) for (const seconds of [8, 60]) assert.equal(stoppedAt(station, seconds), to, `${station} after ${seconds}`);
});

test('at the end of each stretch every piece is at rest', () => {
  const settled = (phase: number, where: string): void => assert.ok(phase === 0 || phase === 1, `${where}: ${phase}`);
  for (let tile: number = STATION.tunnelFrom; tile <= STATION.tunnelTo; tile++) for (const delay of [0, 11, CHANGE.tunnelDelay]) settled(tilePhase(WAVES.tunnel, TUNNEL.to, tile, delay), `panel ${tile}`);
  for (let tile: number = STATION.plateFrom - 22; tile <= STATION.rampFrom; tile++) for (const delay of [0, CHANGE.cityDelay]) settled(nightPhase(NIGHT.to, tile, delay), `city ${tile}`);
  for (let tile: number = STATION.plateFrom; tile <= STATION.plateTo; tile++) settled(tilePhase(coastTime('day-to-night').waves.plates, NIGHT.to, tile, 20), `plate ${tile}`);
  assert.equal(worldAt(NIGHT.to).night, 1);
  assert.equal(worldAt(TUNNEL.to).dusk, 1);
  assert.equal(worldAt(BRIDGE.to).night, 0);
  assert.equal(nightPhase(BRIDGE.to, STATION.rampFrom, CHANGE.cityDelay), 0);
});

test('no stretch is long, none touches the next, and each begins with its first wave', () => {
  for (const { from, to } of STRETCHES) assert.ok(to > from && to - from < 360, `${from} to ${to}`);
  assert.ok(TUNNEL.to < NIGHT.from && NIGHT.to < BRIDGE.from);
  assert.ok(TUNNEL.from <= WAVES.tunnel.trigger && NIGHT.from <= WAVES.swap.trigger && NIGHT.from <= TURN.nightFrom && BRIDGE.from <= WAVES.dissolve.trigger && BRIDGE.from <= TURN.dayFrom);
});

test('a car at racing speed sees the place where it is, all the way round', () => {
  const change = createChange();
  for (let station = 0; station < COURSE_METRES * 2; station += 60 * DT) assert.ok(Math.abs(change.step(station % COURSE_METRES, DT) - station % COURSE_METRES) < 1e-9, String(station));
});

test('a slow car never sees the world behind it or past the end of the stretch', () => {
  const change = createChange();
  change.step(400, DT);
  for (let station = 400; station < 1800; station += 9 * DT) {
    const shown = change.step(station, DT), stretch = stretchAt(station);
    assert.ok(shown >= station && shown <= (stretch?.to ?? station), `${station}: ${shown}`);
  }
});

test('backing out brings the day back as a movement', () => {
  const change = createChange();
  let shown = change.step(600, DT);
  for (let station = 600; station < 690; station += 30 * DT) shown = change.step(station, DT);
  for (let time = 0; time < 9; time += DT) shown = change.step(690, DT);
  assert.equal(shown, NIGHT.to);
  let station = 690, largest = 0;
  for (let time = 0; time < 9; time += DT) {
    station = Math.max(640, station - 8 * DT);
    const next = change.step(station, DT);
    largest = Math.max(largest, Math.abs(next - shown));
    shown = next;
  }
  assert.equal(shown, 640);
  assert.ok(largest < 4, String(largest));
});

test('a restart or a car put down elsewhere sees that place at rest at once', () => {
  const change = createChange();
  change.step(690, DT);
  assert.equal(change.step(0, DT), 0);
  assert.equal(change.step(700, DT), NIGHT.to);
  assert.equal(change.step(1200, DT), 1200);
  assert.equal(change.step(COURSE_METRES - 1, DT), COURSE_METRES - 1);
  assert.equal(change.step(1, DT), 1);
});
