import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, lessonShapes, validateShape } from '../src/shapes.js';

test('все эталоны описаны корректно', () => {
  for (const shape of SHAPES) assert.deepEqual(validateShape(shape), [], shape.id);
});

test('id эталонов уникальны', () => {
  const ids = SHAPES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('в урок попадают только проверенные носителем', () => {
  const shapes = [
    { id: 'a', verified: true },
    { id: 'b', verified: false },
    { id: 'c' },
  ];
  assert.deepEqual(lessonShapes(shapes).map((s) => s.id), ['a']);
});

test('тестовые формы разработчика не проверены и не попадают в урок', () => {
  for (const shape of SHAPES.filter((s) => s.id.startsWith('test-'))) {
    assert.equal(shape.verified, false, shape.id);
  }
  assert.equal(lessonShapes().some((s) => s.id.startsWith('test-')), false);
});

test('validateShape находит ошибки', () => {
  const errors = validateShape({ id: 'x', title: 'X', verified: 'yes', source: 's', palm: 'up', fingers: {} });
  assert.ok(errors.length >= 3);
});
