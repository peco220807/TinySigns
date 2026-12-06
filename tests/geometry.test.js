import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleBetween, cross, jointFlexion } from '../src/geometry.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('angleBetween: базовые углы', () => {
  close(angleBetween({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), 90);
  close(angleBetween({ x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }), 0);
  close(angleBetween({ x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }), 180);
  close(angleBetween({ x: 1, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }), 45, 1e-6);
});

test('angleBetween: нулевой вектор даёт 0, а не NaN', () => {
  assert.equal(angleBetween({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), 0);
});

test('cross: правая тройка', () => {
  assert.deepEqual(cross({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), { x: 0, y: 0, z: 1 });
});

test('jointFlexion: прямая — 0°, прямой угол — 90°', () => {
  const a = { x: 0, y: 0, z: 0 };
  close(jointFlexion(a, { x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }), 0);
  close(jointFlexion(a, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }), 90);
});
