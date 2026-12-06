import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStabilizer } from '../src/stable.js';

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
