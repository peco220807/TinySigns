import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FINGERS,
  analyzeHand,
  fingerFlexion,
  flexionState,
  handFromLabel,
  palmDirection,
} from '../src/handshape.js';
import { makeHand, mirrorX, rotateY } from './helpers.js';

const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/woman_hands.json', import.meta.url), 'utf8'),
);

test('прямая рука: сгибание ≈ 0 у всех пальцев', () => {
  const pts = makeHand();
  for (const f of FINGERS) close(fingerFlexion(pts, f), 0);
});

test('сгибание пальца — сумма углов в суставах', () => {
  const pts = makeHand({ index: [70, 90, 50], middle: [20, 40, 30], thumb: [40, 30] });
  close(fingerFlexion(pts, 'index'), 210);
  close(fingerFlexion(pts, 'middle'), 90);
  close(fingerFlexion(pts, 'thumb'), 70);
  close(fingerFlexion(pts, 'ring'), 0);
});

test('flexionState: границы для длинных пальцев и большого', () => {
  assert.equal(flexionState('index', 0), 'straight');
  assert.equal(flexionState('index', 79.9), 'straight');
  assert.equal(flexionState('index', 80), 'half');
  assert.equal(flexionState('index', 149.9), 'half');
  assert.equal(flexionState('index', 150), 'bent');
  assert.equal(flexionState('thumb', 39.9), 'straight');
  assert.equal(flexionState('thumb', 40), 'half');
  assert.equal(flexionState('thumb', 90), 'bent');
});

test('flexionState: значения калибровки с живой руки', () => {
  // Открытая ладонь (пальцы вместе и разведены) — все прямые.
  for (const v of [33, 46, 50, 52, 54, 57, 60, 66]) assert.equal(flexionState('index', v), 'straight');
  for (const v of [23, 29]) assert.equal(flexionState('thumb', v), 'straight');
  // Кулак — все согнуты.
  for (const v of [209, 225, 232, 243]) assert.equal(flexionState('index', v), 'bent');
  assert.equal(flexionState('thumb', 115), 'bent');
});

test('handFromLabel', () => {
  assert.equal(handFromLabel('Left'), 'left');
  assert.equal(handFromLabel('Right'), 'right');
  assert.equal(handFromLabel(undefined), null);
});

test('palmDirection: правая рука ладонью к камере, от камеры, боком', () => {
  const pts = makeHand();
  assert.equal(palmDirection(pts, 'right').facing, 'toward_camera');
  close(palmDirection(pts, 'right').angle, 0);
  assert.equal(palmDirection(rotateY(pts, 180), 'right').facing, 'away_from_camera');
  assert.equal(palmDirection(rotateY(pts, 90), 'right').facing, 'side');
});

test('palmDirection: левая рука (зеркало правой) тоже ладонью к камере', () => {
  const left = mirrorX(makeHand());
  assert.equal(palmDirection(left, 'left').facing, 'toward_camera');
  assert.equal(palmDirection(rotateY(left, 180), 'left').facing, 'away_from_camera');
});

test('analyzeHand: нет руки → null', () => {
  assert.equal(analyzeHand(undefined), null);
  assert.equal(analyzeHand({ worldLandmarks: [] }), null);
});

test('analyzeHand: синтетическая правая рука с согнутым указательным', () => {
  const result = {
    worldLandmarks: [makeHand({ index: [70, 90, 50] })],
    handedness: [[{ categoryName: 'Right', score: 0.99 }]],
  };
  const shape = analyzeHand(result);
  assert.equal(shape.hand, 'right');
  assert.equal(shape.palm.facing, 'toward_camera');
  assert.equal(shape.fingers.index.state, 'bent');
  assert.equal(shape.fingers.middle.state, 'straight');
});

test('реальное фото: рука, тянущаяся к камере, — левая, ладонью к камере', () => {
  const shape = analyzeHand(fixture, 0);
  assert.equal(shape.hand, 'left');
  assert.equal(shape.palm.facing, 'toward_camera');
});

test('реальное фото: рука у лба — правая', () => {
  assert.equal(analyzeHand(fixture, 1).hand, 'right');
});
