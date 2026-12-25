import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStorm, stepRain, stepStorm, STORM } from './storm.ts';

test('storm fires a lightning flash before its delayed thunder clap and modulates rain squalls', () => {
  const storm = createStorm(() => 0.5);
  storm.nextFlashIn = 0.05;
  let sawFlash = false, sawThunder = false, flashBeforeThunder = false;
  for (let i = 0; i < 200; i++) {
    const sample = stepStorm(storm, 1, 0.02, () => 0.2);
    assert.ok(sample.rainScale >= STORM.squallMinShare - 1e-6 && sample.rainScale <= STORM.squallMaxShare + 1e-6);
    if (sample.flash > 0.4) {
      sawFlash = true;
      if (!sawThunder) flashBeforeThunder = true;
    }
    if (sample.thunder) sawThunder = true;
  }
  assert.ok(sawFlash && sawThunder && flashBeforeThunder);
});

test('clear weather suppresses lightning and thunder', () => {
  const storm = createStorm(() => 0);
  storm.nextFlashIn = 0.01;
  for (let i = 0; i < 60; i++) {
    const sample = stepStorm(storm, 0, 0.05, () => 0);
    assert.equal(sample.flash, 0);
    assert.equal(sample.thunder, false);
  }
});

test('turning the rain off or on passes through every strength between and arrives', () => {
  for (const [from, to] of [[1, 0], [0, 1]] as const) {
    const seen = [from as number];
    for (let i = 0; i < 60 * 20 && seen.at(-1) !== to; i++) seen.push(stepRain(seen.at(-1) ?? 0, to, 1 / 60));
    assert.equal(seen.at(-1), to);
    assert.ok(seen.length > 60 * 5 && seen.length < 60 * 15, `${seen.length} frames`);
    seen.slice(1).forEach((strength, i) => assert.ok(Math.abs(strength - (seen[i] ?? 0)) < 0.02));
    assert.equal(stepRain(to, to, 1 / 60), to);
  }
});
