import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FACE_CODE, LIVERIES, WRAP, type PlacedMark } from './car-livery.ts';
import { GAME } from '../game.ts';
import { createMarkUniforms, fitText, MARK_CELLS, MARKS, markAspect, placeMarks } from './car-marks.ts';

const boxes = Object.values(MARK_CELLS).map(({ box }) => box);

test('the marks stay inside their sheet and never overlap', () => {
  boxes.forEach(([x, y, width, height], index) => {
    assert.ok(x >= 0 && y >= 0 && x + width <= MARKS.width && y + height <= MARKS.height);
    for (const [left, top, wide, tall] of boxes.slice(index + 1)) {
      assert.ok(x + width <= left || left + wide <= x || y + height <= top || top + tall <= y);
    }
  });
});

test('the printed names are the fictional ones the game owns', () => {
  const words = Object.values(MARK_CELLS).map(({ text }) => text).filter(Boolean);
  assert.deepEqual(words, [GAME.name.toUpperCase(), '61', 'POTHOLE FM', 'OLIO SERENA', 'MIRAGE COAST']);
});

test('placing marks keeps their shape, size and ink', () => {
  const uniforms = createMarkUniforms(null), mark: PlacedMark = { mark: 'number', face: 'side', centre: [0.1, 0.6], width: 0.5, turn: 0, ink: 2 };
  placeMarks(uniforms, [mark]);
  assert.equal(uniforms.uMarks.value, 1);
  assert.deepEqual(uniforms.uMarkAt.value[0]?.toArray(), [0.1, 0.6, 2, 0]);
  assert.deepEqual(uniforms.uMarkKind.value[0]?.toArray(), [FACE_CODE.side, 2, markAspect('number')]);
});

test('taking the wrap off clears its marks and a long list stops at the last slot', () => {
  const uniforms = createMarkUniforms(null), { marks } = LIVERIES.faultline;
  placeMarks(uniforms, Array.from({ length: WRAP.marks + 3 }, () => marks[0]).filter((mark) => mark !== undefined));
  assert.equal(uniforms.uMarks.value, WRAP.marks);
  placeMarks(uniforms, []);
  assert.equal(uniforms.uMarks.value, 0);
});

test('a long name on the car shrinks instead of being squeezed, and a short one is not pulled wide', () => {
  const [narrowest, widest] = MARKS.stretch;
  for (const wide of [300, 1200, 2400, 5200]) {
    const fit = fitText(1970, 280, wide, 210);
    assert.ok(fit.over / fit.down > narrowest - 1e-9 && fit.over / fit.down < widest + 1e-9, String(wide));
    assert.ok(fit.left >= -1e-9 && fit.top >= -1e-9);
    assert.ok(wide * fit.over <= 1970 + 1e-6 && 210 * fit.down <= 280 + 1e-6);
  }
});
