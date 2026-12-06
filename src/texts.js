// Тексты урока для пользователя. Собраны в одном месте для проверки.
//
// Кто проверяет:
//   CHECK_TEXTS (формулировки «Что проверяет приложение») — носитель РЖЯ;
//   UI_TEXTS (кнопки, сообщения, пустые состояния)         — владелец проекта.
// Подсказки по ошибкам лежат в feedback.js и тоже проверяются носителем.
// Описания формы руки для букв пишет носитель в самом эталоне (shapes.js).

import { FINGERS } from './handshape.js';

export const UI_TEXTS = {
  pickerLabel: 'Выберите букву',
  unverified: 'не проверено',
  videoPlaceholder: 'Видео-эталон появится после записи носителем РЖЯ.',
  videoLabel: (title) => `Видео-эталон: ${title}`,
  descriptionHeading: 'Форма руки',
  descriptionMissing: 'Описание ещё не добавлено.',
  descriptionBy: (who) => `Описание: ${who}`,
  checksHeading: 'Что проверяет приложение',
  scopeNote: 'Приложение проверяет только форму руки в кадре.',
  success: 'Получилось!',
  next: 'Следующая буква',
  skip: 'Пропустить',
  restart: 'Начать заново',
  lessonDone: (passed, total) => `Урок пройден: ${passed} из ${total}.`,
  noShapes:
    'Эталоны букв ещё не добавлены: их проверяют носители РЖЯ. ' +
    'Пока приложение показывает только, видна ли рука в кадре.',
  letterMissing: (letter) =>
    `Для буквы «${letter}» ещё нет проверенного эталона. Выберите другую букву.`,
  debugNote:
    'Режим отладки: тестовые формы не являются буквами РЖЯ и нужны только для проверки механизма.',
};

// ЧЕРНОВИК: формулировки проверит носитель РЖЯ.
export const CHECK_TEXTS = {
  palm: {
    toward_camera: 'Ладонь повёрнута к камере.',
    away_from_camera: 'К камере повёрнута тыльная сторона ладони.',
    side: 'Рука повёрнута к камере ребром.',
  },
  fingerGroups: {
    straight: 'Прямые',
    half: 'Полусогнуты',
    bent: 'Согнуты',
  },
  fingerNames: {
    thumb: 'большой',
    index: 'указательный',
    middle: 'средний',
    ring: 'безымянный',
    pinky: 'мизинец',
  },
};

// Список строк «Что проверяет приложение» по полям эталона.
// Это пересказ полей эталона, а не описание буквы.
export function describeChecks(shape) {
  const lines = [CHECK_TEXTS.palm[shape.palm]];
  for (const state of ['straight', 'half', 'bent']) {
    const names = FINGERS.filter((f) => shape.fingers[f] === state).map(
      (f) => CHECK_TEXTS.fingerNames[f],
    );
    if (names.length) lines.push(`${CHECK_TEXTS.fingerGroups[state]}: ${names.join(', ')}.`);
  }
  return lines;
}

// Подпись кнопки буквы: буква, а у тестовых форм — название.
export function shapeLabel(shape) {
  return shape.letter ?? shape.title;
}
