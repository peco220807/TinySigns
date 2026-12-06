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

const VALID = {
  id: 'x', title: 'X', letter: null, verified: false, source: 's',
  description: null, descriptionSource: null, video: null, palm: 'side',
  fingers: { thumb: 'bent', index: 'straight', middle: 'straight', ring: 'bent', pinky: 'bent' },
};

test('validateShape: корректный тестовый эталон без буквы', () => {
  assert.deepEqual(validateShape(VALID), []);
});

test('validateShape: letter — одна заглавная буква или null', () => {
  assert.deepEqual(validateShape({ ...VALID, letter: 'Ё' }), []);
  assert.equal(validateShape({ ...VALID, letter: 'ж' }).length, 1);
  assert.equal(validateShape({ ...VALID, letter: 'AB' }).length, 1);
  assert.equal(validateShape({ ...VALID, letter: undefined }).length, 1);
});

test('validateShape: проверенному эталону нужны буква, описание и автор описания', () => {
  const errors = validateShape({ ...VALID, verified: true });
  assert.equal(errors.length, 3, errors.join('; '));
  assert.deepEqual(
    validateShape({ ...VALID, verified: true, letter: 'Б', description: 'Текст', descriptionSource: 'Автор' }),
    [],
  );
});

test('validateShape: пустая строка вместо описания — ошибка', () => {
  assert.equal(validateShape({ ...VALID, description: '  ' }).length, 1);
});

test('validateShape находит ошибки', () => {
  const errors = validateShape({ id: 'x', title: 'X', verified: 'yes', source: 's', palm: 'up', fingers: {} });
  assert.ok(errors.length >= 3);
});
