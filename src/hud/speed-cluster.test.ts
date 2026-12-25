import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR } from '../../sim/coastline/drive.ts';
import { fake, withFakeDom } from '../../test/fake-dom.ts';
import { UNITS } from '../units.ts';
import { CLUSTER, createSpeedCluster, damageText, dash, needsRepair, nitroStateOf, repairText, segmentFill, type ClusterView } from './speed-cluster.ts';

const VIEW: ClusterView = { speedKmh: 160.9344, gear: 2, reversing: false, rpm: 0.5, boost: 1, boosting: false, damage: 0 };

test('nitro is firing, cooling, refilling or ready', () => {
  assert.equal(nitroStateOf(0.5, true, 0.4), 'firing');
  assert.equal(nitroStateOf(0.5, false, 0.4), 'cooling');
  assert.equal(nitroStateOf(CAR.boostMinToFire * 0.5, false, 0), 'refill');
  assert.equal(nitroStateOf(CAR.boostMinToFire, false, 0), 'ready');
});

test('the tach fills one segment after another and survives odd input', () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => segmentFill(0.625, i, 4)), [1, 1, 0.5, 0]);
  assert.equal(segmentFill(3, 3, 4), 1);
  assert.equal(segmentFill(-1, 0, 4), 0);
  assert.equal(segmentFill(Number.NaN, 0, 4), 0);
  assert.equal(dash(0.5), '0.500 2');
});

test('damage stays off the screen until there is some', () => {
  assert.equal(damageText(0), '');
  assert.equal(damageText(0.34), 'Damage 34%');
});

test('the number is followed by its unit, and both change at once with the setting', () => {
  withFakeDom(() => {
    UNITS.set('mph');
    const cluster = createSpeedCluster(false), element = fake(cluster.element);
    cluster.write(VIEW);
    const speed = element.byClass('speed')[0], unit = element.byClass('unit')[0];
    assert.equal(speed?.textContent, '100');
    assert.equal(unit?.textContent, 'mph');
    assert.equal(element.children.indexOf(unit ?? element), element.children.indexOf(speed ?? element) + 1);
    UNITS.set('kmh');
    assert.equal(speed?.textContent, '161');
    assert.match(unit?.textContent ?? '', /km\/h$/);
    UNITS.set('mph');
  });
});

test('damage worth stopping for says how to repair it, with keys and with touch', () => {
  const least = CLUSTER.repairFrom;
  assert.equal(needsRepair(least - 0.01), false);
  assert.equal(needsRepair(least), true);
  for (const [touch, words] of [[false, 'R repairs'], [true, 'Reset repairs']] as const) {
    assert.deepEqual([0, 0.24, 0.25, 1].map((damage) => repairText(damage, touch)), ['', '', words, words]);
  }
});

test('the repair line comes under the number and goes with the damage', () => {
  withFakeDom(() => {
    const cluster = createSpeedCluster(false), damage = fake(cluster.damage);
    const shown = (): string[] => damage.children.map((line) => line.children.filter((text) => !text.classes.has('after')).at(-1)?.textContent ?? '');
    cluster.write({ ...VIEW, damage: 0.24 });
    assert.deepEqual(shown(), ['Damage 24%', '']);
    cluster.write({ ...VIEW, damage: 0.97 });
    assert.deepEqual(shown(), ['Damage 97%', 'R repairs']);
    assert.equal(damage.byClass('damage-share')[0]?.classes.has('bad'), true);
    cluster.write(VIEW);
    assert.deepEqual(shown(), ['', '']);
    assert.equal(damage.byClass('damage-share')[0]?.classes.has('bad'), false);
  });
});

test('a calm drive has no damage number and no nitro on the dial, and still says what repairs the car', () => {
  withFakeDom(() => {
    const parts = (scored: boolean, nitro: boolean): readonly unknown[] => {
      const cluster = createSpeedCluster(false, { scored, nitro }), element = fake(cluster.element), damage = fake(cluster.damage);
      cluster.sweep(VIEW, 1 / 60);
      cluster.write({ ...VIEW, damage: 0.8 });
      return [element.byClass('nitro').length, element.byClass('nitro-icon').length, damage.byClass('damage-share').length, damage.textContent];
    };
    assert.deepEqual(parts(true, true), [2, 1, 1, 'Damage 80%R repairs']);
    assert.deepEqual(parts(false, false), [0, 0, 0, 'R repairs']);
    assert.deepEqual(parts(false, true), [2, 1, 0, 'R repairs']);
  });
});
