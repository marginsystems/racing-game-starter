import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineToneGain, MIX, musicDuckGain } from './audio.ts';

test('the radio dips under nitrous without dropping below the floor', () => {
  assert.equal(musicDuckGain(false), MIX.music);
  assert.ok(musicDuckGain(true) < MIX.music);
  assert.ok(musicDuckGain(true) >= MIX.music * MIX.minMusicShare - 1e-9);
});

test('engineToneGain stacks tunnel resonance, nitrous presence, and racing throttle growl', () => {
  assert.equal(engineToneGain(0, false, false, 1), 0);
  assert.ok(Math.abs(engineToneGain(0, false, true, 1) - MIX.throttleGrowlDb) < 1e-9);
  assert.ok(Math.abs(engineToneGain(1, true, true, 1) - (MIX.tunnelResonanceDb + MIX.nitroPresenceDb + MIX.throttleGrowlDb)) < 1e-9);
});

test('race countdown tones stay subtle so start transitions never clip or overwhelm the mix', () => {
  assert.ok(MIX.countdownBeep <= 0.1);
  assert.ok(MIX.countdownGo <= 0.12);
});
