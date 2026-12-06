// Эталоны формы руки.
//
// Эталоны букв дают только носители РЖЯ. Пока их нет, здесь лежат тестовые
// формы разработчика: verified: false. Они не буквы, в урок не попадают и
// доступны только в режиме отладки (?debug) для проверки механизма сравнения.
//
// Поля эталона:
//   id, title          — идентификатор и название;
//   letter             — буква (одна заглавная буква русского алфавита)
//                        или null для тестовых форм, которые не буквы;
//   verified           — true только после проверки носителем РЖЯ;
//   source             — кто записал и кто проверил эталон;
//   description        — описание формы руки от носителя РЖЯ или null;
//   descriptionSource  — кто написал описание или null;
//   video              — путь к видео-эталону или null (будет заглушка);
//   palm               — 'toward_camera' | 'away_from_camera' | 'side';
//   fingers            — для каждого пальца 'straight' | 'half' | 'bent'.
//
// У проверенного эталона (verified: true) обязательны letter, description
// и descriptionSource: в урок не попадает буква без описания от носителя.

import { FINGERS } from './handshape.js';

export const PALM_VALUES = ['toward_camera', 'away_from_camera', 'side'];
export const FINGER_STATES = ['straight', 'half', 'bent'];

const LETTER_RE = /^[А-ЯЁ]$/;
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTextOrNull = (v) => v === null || isText(v);

export const SHAPES = [
  {
    id: 'test-open-palm',
    title: 'Тест: открытая ладонь',
    letter: null,
    verified: false,
    source: 'Тестовая форма разработчика. Не буква РЖЯ.',
    description: null,
    descriptionSource: null,
    video: null,
    palm: 'toward_camera',
    fingers: { thumb: 'straight', index: 'straight', middle: 'straight', ring: 'straight', pinky: 'straight' },
  },
  {
    id: 'test-fist',
    title: 'Тест: кулак',
    letter: null,
    verified: false,
    source: 'Тестовая форма разработчика. Не буква РЖЯ.',
    description: null,
    descriptionSource: null,
    video: null,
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
  if (shape.letter !== null && !LETTER_RE.test(shape.letter ?? '')) {
    errors.push(`letter должна быть одной заглавной буквой или null: ${shape.letter}`);
  }
  if (!isTextOrNull(shape.description)) errors.push('description должно быть текстом или null');
  if (!isTextOrNull(shape.descriptionSource)) errors.push('descriptionSource должно быть текстом или null');
  if (!isTextOrNull(shape.video)) errors.push('video должно быть путём или null');
  if (shape.verified === true) {
    if (shape.letter === null) errors.push('у проверенного эталона должна быть буква');
    if (!isText(shape.description)) errors.push('у проверенного эталона должно быть описание от носителя');
    if (!isText(shape.descriptionSource)) errors.push('у проверенного эталона должен быть указан автор описания');
  }
  if (!PALM_VALUES.includes(shape.palm)) errors.push(`неизвестный palm: ${shape.palm}`);
  for (const finger of FINGERS) {
    if (!FINGER_STATES.includes(shape.fingers?.[finger])) {
      errors.push(`неизвестное состояние пальца ${finger}: ${shape.fingers?.[finger]}`);
    }
  }
  return errors;
}
