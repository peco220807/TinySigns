import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedFlexion, checkShape, palmMatches, resultKey } from '../src/check.js';
import { analyzeHand } from '../src/handshape.js';
import { makeHand, rotateY } from './helpers.js';

const OPEN = {
  palm: 'toward_camera',
  fingers: { thumb: 'straight', index: 'straight', middle: 'straight', ring: 'straight', pinky: 'straight' },
};
const FIST = {
  palm: 'toward_camera',
  fingers: { thumb: 'bent', index: 'bent', middle: 'bent', ring: 'bent', pinky: 'bent' },
};

const right = (points) =>
  analyzeHand({ worldLandmarks: [points], handedness: [[{ categoryName: 'Right', score: 1 }]] });

test('нет руки → HAND_NOT_VISIBLE', () => {
  assert.deepEqual(checkShape(null, OPEN), { code: 'HAND_NOT_VISIBLE' });
});

test('открытая ладонь против эталона «открытая ладонь» → OK', () => {
  assert.deepEqual(checkShape(right(makeHand()), OPEN), { code: 'OK' });
});

test('согнутый указательный при прямом в эталоне → FINGER_NOT_STRAIGHT', () => {
  const shape = right(makeHand({ index: [70, 90, 50] }));
  assert.deepEqual(checkShape(shape, OPEN), { code: 'FINGER_NOT_STRAIGHT', finger: 'index' });
});

test('прямые пальцы при кулаке в эталоне → FINGER_NOT_BENT', () => {
  const shape = right(makeHand({ index: [70, 90, 50], middle: [70, 90, 50], ring: [70, 90, 50], thumb: [50, 50] }));
  // Мизинец прямой — у него самое большое отклонение.
  assert.deepEqual(checkShape(shape, FIST), { code: 'FINGER_NOT_BENT', finger: 'pinky' });
});

test('из нескольких ошибок выбирается самая большая', () => {
  const shape = right(makeHand({ index: [30, 40, 30], ring: [70, 90, 50] }));
  assert.deepEqual(checkShape(shape, OPEN), { code: 'FINGER_NOT_STRAIGHT', finger: 'ring' });
});

test('поворот ладони проверяется раньше пальцев', () => {
  const shape = right(rotateY(makeHand({ index: [70, 90, 50] }), 180));
  assert.deepEqual(checkShape(shape, OPEN), { code: 'PALM_TURNED', target: 'toward_camera' });
});

test('запас: чуть выше порога «прямой» ещё не ошибка', () => {
  // 85° — выше порога 80°, но в пределах запаса 10°.
  const shape = right(makeHand({ index: [30, 30, 25] }));
  assert.equal(checkShape(shape, OPEN).code, 'OK');
});

test('allowedFlexion: диапазоны с запасом', () => {
  assert.deepEqual(allowedFlexion('index', 'straight'), { min: 0, max: 90 });
  assert.deepEqual(allowedFlexion('index', 'half'), { min: 70, max: 160 });
  assert.deepEqual(allowedFlexion('index', 'bent'), { min: 140, max: Infinity });
  assert.deepEqual(allowedFlexion('thumb', 'straight'), { min: 0, max: 50 });
});

test('palmMatches', () => {
  assert.equal(palmMatches(20, 'toward_camera'), true);
  assert.equal(palmMatches(59, 'toward_camera'), true);
  assert.equal(palmMatches(61, 'toward_camera'), false);
  assert.equal(palmMatches(170, 'away_from_camera'), true);
  assert.equal(palmMatches(90, 'side'), true);
  assert.equal(palmMatches(20, 'side'), false);
});

test('resultKey различает палец и цель', () => {
  assert.notEqual(
    resultKey({ code: 'FINGER_NOT_BENT', finger: 'index' }),
    resultKey({ code: 'FINGER_NOT_BENT', finger: 'pinky' }),
  );
  assert.equal(resultKey({ code: 'OK' }), 'OK::');
});
