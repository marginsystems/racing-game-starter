import { COURSE_METRES, STATION } from './course.ts';
import { PLATE_WAVE, TURN, WAVES, type Wave } from './world.ts';

export interface Stretch {
  readonly from: number;
  readonly to: number;
}

export const CHANGE = {
  metresPerSecond: 45,
  backPerSecond: 160,
  jumpMetres: 40,
  tunnelDelay: 40,
  cityDelay: 34,
  slowestStep: 0.1,
} as const;

const endOf = (wave: Wave, last: number): number => wave.trigger + (last + wave.flipMetres - wave.from) / wave.rate;

export const STRETCHES: readonly Stretch[] = [
  { from: WAVES.tunnel.trigger, to: Math.ceil(Math.max(endOf(WAVES.tunnel, STATION.tunnelTo + CHANGE.tunnelDelay), TURN.duskTo)) },
  { from: PLATE_WAVE.trigger, to: Math.ceil(Math.max(endOf(WAVES.swap, STATION.rampFrom + CHANGE.cityDelay), TURN.nightTo)) },
  { from: WAVES.dissolve.trigger, to: TURN.dayTo },
];

export const stretchAt = (station: number): Stretch | undefined => STRETCHES.find(({ from, to }) => station >= from && station < to);

const settledAt = (station: number): number => stretchAt(station)?.to ?? station;

export interface Change {
  step(station: number, dt: number): number;
}

export function createChange(): Change {
  let shown = 0, before: number | null = null;
  return {
    step(station, dt) {
      const moved = before === null ? COURSE_METRES / 2 : Math.abs(station - before), seconds = Math.min(dt, CHANGE.slowestStep);
      before = station;
      if (COURSE_METRES - moved < CHANGE.jumpMetres) shown = station;
      else if (moved > CHANGE.jumpMetres) return shown = settledAt(station);
      const goal = settledAt(station);
      shown = shown > goal ? Math.max(goal, shown - CHANGE.backPerSecond * seconds) : Math.min(goal, Math.max(station, shown + CHANGE.metresPerSecond * seconds));
      return shown;
    },
  };
}
