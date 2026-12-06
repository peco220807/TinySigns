// Эталоны формы руки.
//
// Эталоны букв дают только носители РЖЯ. Пока их нет, здесь лежат тестовые
// формы разработчика: verified: false. Они не буквы, в урок не попадают и
// доступны только в режиме отладки (?debug) для проверки механизма сравнения.
//
// Поля эталона:
//   id, title  — идентификатор и название;
//   verified   — true только после проверки носителем РЖЯ;
//   source     — кто записал и кто проверил;
//   palm       — 'toward_camera' | 'away_from_camera' | 'side';
//   fingers    — для каждого пальца 'straight' | 'half' | 'bent'.

import { FINGERS } from './handshape.js';

export const PALM_VALUES = ['toward_camera', 'away_from_camera', 'side'];
export const FINGER_STATES = ['straight', 'half', 'bent'];

export const SHAPES = [
  {
    id: 'test-open-palm',
    title: 'Тест: открытая ладонь',
    verified: false,
    source: 'Тестовая форма разработчика. Не буква РЖЯ.',
    palm: 'toward_camera',
    fingers: { thumb: 'straight', index: 'straight', middle: 'straight', ring: 'straight', pinky: 'straight' },
  },
  {
    id: 'test-fist',
    title: 'Тест: кулак',
    verified: false,
    source: 'Тестовая форма разработчика. Не буква РЖЯ.',
    palm: 'toward_camera',
    fingers: { thumb: 'bent', index: 'bent', middle: 'bent', ring: 'bent', pinky: 'bent' },
  },
];

// Эталоны для урока: только проверенные носителем.
export function lessonShapes(shapes = SHAPES) {
  return shapes.filter((s) => s.verified === true);
}

// Список ошибок в описании эталона; пустой — эталон корректен.
export function validateShape(shape) {
  const errors = [];
  if (typeof shape.id !== 'string' || !shape.id) errors.push('нет id');
  if (typeof shape.title !== 'string' || !shape.title) errors.push('нет title');
  if (typeof shape.verified !== 'boolean') errors.push('verified должен быть true или false');
  if (typeof shape.source !== 'string' || !shape.source) errors.push('нет source');
  if (!PALM_VALUES.includes(shape.palm)) errors.push(`неизвестный palm: ${shape.palm}`);
  for (const finger of FINGERS) {
    if (!FINGER_STATES.includes(shape.fingers?.[finger])) {
      errors.push(`неизвестное состояние пальца ${finger}: ${shape.fingers?.[finger]}`);
    }
  }
  return errors;
}
