import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeChecks, shapeLabel } from '../src/texts.js';
import { SHAPES } from '../src/shapes.js';

test('describeChecks: поворот ладони и группы пальцев', () => {
  const lines = describeChecks({
    palm: 'side',
    fingers: { thumb: 'bent', index: 'straight', middle: 'straight', ring: 'half', pinky: 'bent' },
  });
  assert.deepEqual(lines, [
    'Рука повёрнута к камере ребром.',
    'Прямые: указательный, средний.',
    'Полусогнуты: безымянный.',
    'Согнуты: большой, мизинец.',
  ]);
});

test('describeChecks: пустые группы не выводятся', () => {
  const lines = describeChecks(SHAPES.find((s) => s.id === 'test-open-palm'));
  assert.deepEqual(lines, [
    'Ладонь повёрнута к камере.',
    'Прямые: большой, указательный, средний, безымянный, мизинец.',
  ]);
});

test('shapeLabel: буква или название тестовой формы', () => {
  assert.equal(shapeLabel({ letter: 'В', title: 'Буква В' }), 'В');
  assert.equal(shapeLabel({ letter: null, title: 'Тест: кулак' }), 'Тест: кулак');
});
