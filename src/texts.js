// Тексты урока для пользователя. Собраны в одном месте для проверки.
//
// Кто проверяет:
//   CHECK_TEXTS (формулировки «Что проверяет приложение») — носитель РЖЯ;
//   UI_TEXTS (кнопки, сообщения, пустые состояния)         — владелец проекта.
//   HOME_TEXTS, REMINDER_TEXTS (главная страница)          — владелец проекта.
// Подсказки по ошибкам лежат в feedback.js и тоже проверяются носителем.
// Описания формы руки для букв пишет носитель в самом эталоне (shapes.js).
//
// На главной странице нет текстов о форме букв и пальцев и нет оценок
// правильности: это проверяет tests/texts.test.js.

import { FINGERS } from './handshape.js';

export const HOME_TEXTS = {
  greeting: (name) => `Привет, ${name}!`,
  greetingNoName: 'Привет!',
  nameLabel: 'Как вас зовут?',
  nameSave: 'Сохранить',
  privacy:
    'Видео обрабатывается только в вашем браузере. Оно не отправляется на сервер и не сохраняется. ' +
    'Прогресс хранится только в этом браузере.',
  progressLabel: 'Прогресс',
  progressLetters: (n) => `Букв потренировано: ${n}`,
  progressWords: (n) => `Слов пройдено: ${n}`,
  progressStreak: (n) => `Дней подряд: ${n}`,
  storageUnavailable: 'Прогресс не сохранится после закрытия страницы',

  modesLabel: 'Режим',
  modeLetters: 'Буквы',
  modeWords: 'Слова',

  lettersPrompt: 'Повторите букву перед камерой.',
  letterPickerLabel: 'Выберите букву',
  hardLetter: 'сложная',
  hardLetterNote: 'Сложная буква: модель различает её хуже остальных.',
  practicedMark: 'потренирована',
  nextLetter: 'Следующая буква',

  wordPrompt: 'Покажите слово по буквам, по порядку.',
  wordProgress: (i, n) => `Буква ${i} из ${n}`,
  wordLetterRecognized: (letter) => `Модель распознала: ${letter}`,
  wordPassed: (word) => `Слово пройдено: ${word}`,
  skipWord: 'Пропустить слово',
  nextWord: 'Следующее слово',
  hardLegend: 'Подчёркнуты сложные буквы.',

  repeatHeading: 'Повторить',
  repeatNote: 'Буквы, которые модель распознавала реже, и буквы, которые вы пропускали.',
  repeatEmpty: 'Пока нечего повторять.',

  cameraLabel: 'Камера',
  cameraStart: 'Включить камеру',
  cameraStop: 'Выключить камеру',
  experimentBadge: 'Эксперимент',
  modelInfoButton: 'О модели',
  modelInfo:
    'Модель обучена на открытом датасете Bukva. Точность для носителей РЖЯ не проверена. ' +
    'Распознаются 25 статических букв.',
  modelResult: (letter, percent) => `Модель считает: ${letter}, ${percent}%`,
  modelNoResult: 'Модель считает: —',
  modelLoading: 'Модель букв загружается…',
  modelFailed: 'Модель букв не загрузилась. Обновите страницу.',

  lessonLink: 'Проверка формы руки по эталонам',
};

// Напоминания о камере и положении руки (коды — src/reminders.js).
export const REMINDER_TEXTS = {
  SHOW_HAND: 'Покажите руку в кадр',
  MOVE_CLOSER: 'Приблизьте руку',
  HOLD_STILL: 'Держите позу на секунду',
  ADD_LIGHT: 'Включите свет спереди',
};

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
