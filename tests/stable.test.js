import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStabilizer, createSuccessTracker } from '../src/stable.js';

test('результат показывается только после удержания', () => {
  const s = createStabilizer(400);
  assert.equal(s.push('A', 'a', 0), null);
  assert.equal(s.push('A', 'a', 399), null);
  assert.equal(s.push('A', 'a', 400), 'a');
});

test('короткий скачок не меняет показанный результат', () => {
  const s = createStabilizer(400);
  s.push('A', 'a', 0);
  s.push('A', 'a', 500);
  assert.equal(s.push('B', 'b', 600), 'a');
  assert.equal(s.push('A', 'a', 700), 'a');
  assert.equal(s.push('B', 'b', 800), 'a');
  assert.equal(s.push('B', 'b', 1200), 'b');
});

test('reset сбрасывает показанный результат', () => {
  const s = createStabilizer(400);
  s.push('A', 'a', 0);
  s.push('A', 'a', 400);
  s.reset();
  assert.equal(s.push('A', 'a', 500), null);
});

test('успех засчитывается, когда OK держится holdMs подряд', () => {
  const t = createSuccessTracker(1500);
  assert.equal(t.push(true, 0), false);
  assert.equal(t.push(true, 1499), false);
  assert.equal(t.push(true, 1500), true);
  assert.equal(t.push(true, 3000), false); // только один раз
});

test('перерыв в OK сбрасывает отсчёт', () => {
  const t = createSuccessTracker(1500);
  t.push(true, 0);
  t.push(false, 1000);
  assert.equal(t.push(true, 1100), false);
  assert.equal(t.push(true, 2500), false);
  assert.equal(t.push(true, 2600), true);
});

test('reset позволяет засчитать снова', () => {
  const t = createSuccessTracker(100);
  t.push(true, 0);
  assert.equal(t.push(true, 100), true);
  t.reset();
  t.push(true, 200);
  assert.equal(t.push(true, 300), true);
});
