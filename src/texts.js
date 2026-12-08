// Тексты урока для пользователя. Собраны в одном месте для проверки.
//
// Кто проверяет:
//   CHECK_TEXTS (формулировки «Что проверяет приложение») — носитель РЖЯ;
//   UI_TEXTS (кнопки, сообщения, пустые состояния)         — владелец проекта.
//   HOME_TEXTS, REMINDER_TEXTS (главная страница)          — владелец проекта;
//   казахские версии (src/texts-kk.js) — носитель казахского языка.
// Подсказки по ошибкам лежат в feedback.js и тоже проверяются носителем.
// Описания формы руки для букв пишет носитель в самом эталоне (shapes.js).
//
// На главной странице нет текстов о форме букв и пальцев и нет оценок
// правильности: это проверяет tests/texts.test.js.

import { FINGERS } from './handshape.js';
import {
  CAMERA_TEXTS_KK,
  HOME_TEXTS_KK,
  PWA_TEXTS_KK,
  REMINDER_TEXTS_KK,
  SIGNS_TEXTS_KK,
} from './texts-kk.js';

const HOME_TEXTS_RU = {
  appName: 'TinySigns',
  greeting: (name) => `Привет, ${name}!`,
  greetingNoName: 'Привет!',
  tagline: 'Учим дактильную азбуку вместе с Тони',
  nameLabel: 'Как тебя зовут?',
  nameSave: 'Готово',
  privacy:
    'Видео обрабатывается только в вашем браузере. Оно не отправляется на сервер и не сохраняется. ' +
    'Прогресс хранится только в этом браузере.',
  progressLabel: 'Прогресс',
  progressLetters: (n) => `Букв распознано: ${n}`,
  progressWords: (n) => `Слов пройдено: ${n}`,
  progressSigns: (n, total) => `Жестов узнано: ${n} из ${total}`,
  progressStreak: (n) => `Дней подряд: ${n}`,
  storageUnavailable: 'Прогресс не сохранится после закрытия страницы',

  modesLabel: 'Режим',
  modeLetters: 'Буквы',
  modeWords: 'Слова по буквам',
  modeSigns: 'Слова',
  modeVideo: 'Видеоуроки',


  videoHeading: 'Видеоуроки от преподавателей',
  videoText: 'Видео мы будем снимать в будущем со специальной командой профессионалов и носителями РЖЯ.',
  videoLesson: (n) => `Урок ${n}`,
  videoSoon: 'Скоро',
  videoPlay: 'Видео появится позже',

  lettersPrompt: 'Повтори букву перед камерой.',
  letterPickerLabel: 'Выбери букву',
  hardLetter: 'сложная',
  hardLetterNote: 'Сложная буква: модель различает её хуже остальных.',
  practicedMark: 'есть наклейка',
  nextLetter: 'Следующая буква',

  albumHeading: 'Альбом наклеек',
  albumNote: (seconds) =>
    `Наклейка появляется, когда модель распознаёт букву ${seconds} с подряд. Нажми на ячейку, чтобы выбрать букву.`,
  albumCount: (n, total) => `${n} из ${total}`,
  hardLegend: '★ — сложная буква: модель различает её хуже остальных.',

  wordPrompt: 'Покажи слово по буквам, по порядку.',
  wordProgress: (i, n) => `Буква ${i} из ${n}`,
  wordLetterRecognized: (letter) => `Модель распознала: ${letter}`,
  wordPassed: (word) => `Слово пройдено: ${word}`,
  skipWord: 'Пропустить слово',
  nextWord: 'Следующее слово',

  repeatHeading: 'Повторить',
  repeatNote: 'Буквы, которые модель распознавала реже, и пропущенные буквы.',
  repeatEmpty: 'Пока нечего повторять.',

  cameraLabel: 'Камера',
  cameraStart: 'Включить камеру',
  cameraStop: 'Выключить камеру',
  holdLabel: 'Модель смотрит на букву',
  experimentBadge: 'Эксперимент',
  modelInfoButton: 'О модели',
  modelInfo:
    'Модель обучена на открытом датасете Bukva. Точность для носителей РЖЯ не проверена. ' +
    'Распознаются 25 статических букв.',
  modelResult: (letter, percent) => `Тони считает: ${letter}, ${percent}%`,
  modelNoResult: 'Тони считает: —',
  modelLoading: 'Модель букв загружается…',
  modelFailed: 'Модель букв не загрузилась. Обнови страницу.',
  confidenceLabel: 'Уверенность модели',
  targetNeed: (letter) => `Нужна: ${letter}`,
  targetSees: (letter) => `Модель видит: ${letter}`,

  // Режим отладки (?debug): для проверки модели, не для ребёнка.
  debugHeading: 'Отладка модели',
  debugTop: 'Три самые вероятные буквы',
  debugHand: (label) => `Метка руки MediaPipe: ${label ?? '—'}`,
  debugSwap: 'Поменять метки «левая / правая» (проверка зеркалирования)',

  // Тексты для ребёнка — на «ты»; окно «Для родителей» — на «вы».
  // Реплики персонажа — кота Тони: только о камере, старании и о том, что увидела модель.
  mascotName: 'Тони',
  mascotStart: 'Включи камеру — и начнём!',
  mascotWatching: 'Смотрю!',
  cheerSticker: (letter) => `Новая наклейка: ${letter}!`,
  cheerModelSaw: (letter) => `Модель увидела: ${letter}!`,
  cheerWord: (word) => `Слово собрано: ${word}!`,

  parentsButton: 'Для родителей',
  parentsHeading: 'Для родителей',
  parentsProgressHeading: 'Прогресс',
  parentsModelHeading: 'О модели',
  parentsModelText:
    'Ответ «Тони считает» — это предположение компьютерной модели, а не оценка жеста. ' +
    'Модель распознаёт 25 статических букв; буквы Д, Ё, З, Й, Ц, Щ, Ъ, Ь показываются движением ' +
    'и в тренировке не используются. Наклейка появляется, когда модель распознала букву.',
  parentsPrivacyHeading: 'Приватность',
  resetProgress: 'Сбросить прогресс',
  resetConfirm: 'Сбросить имя и весь прогресс? Это нельзя отменить.',
  close: 'Закрыть',

  lessonLink: 'Проверка формы руки по эталонам',
};

// Вкладка «Слова»: жесты целых слов (src/word-model.js, src/sign-recorder.js).
// Для ребёнка — на «ты». Название жеста всегда в кавычках «…»: это слово,
// а не оценка (среди жестов есть «верно»). Названия — в src/signs.js.
const SIGNS_TEXTS_RU = {
  heading: 'Жесты целых слов',
  note: 'Выбери слово, посмотри жест и покажи его в камеру. Модель сравнит твой жест с записями, одобренными носителем РЖЯ.',
  pickerLabel: 'Выбор жеста',
  current: (label) => `Слово: «${label}»`,
  watch: 'Посмотреть жест',
  watchHide: 'Скрыть жест',
  slow: '🐢 Медленно',
  demoNote: 'Тони повторяет жест по точкам рук из записи — без видео и без лица.',
  demoFailed: 'Показ жеста не загрузился.',
  record: 'Покажи жест',
  needCamera: 'Сначала включи камеру',
  ready: 'Приготовься!',
  recording: 'Показывай!',
  thinking: 'Модель сравнивает…',
  result: (label, percent) => `Тони считает: «${label}», ${percent}%`,
  notRecognized: 'Модель не узнала жест',
  noHands: 'Покажи руки в кадр',
  again: 'Давай ещё раз!',
  cheerNew: (label) => `Новая наклейка: «${label}»!`,
  cheerSaw: (label) => `Модель узнала: «${label}»!`,
  albumHeading: 'Наклейки за жесты',
  albumCount: (n, total) => `${n} из ${total}`,
  modelLoading: 'Загружаем модель слов…',
  modelFailed: 'Модель слов не загрузилась.',
  info:
    'Модель слов — эксперимент: она сравнивает жест с записями одного человека (по два раза на слово), ' +
    'одобренными носителем РЖЯ. На детях модель не проверялась. Наклейка появляется, когда модель узнала жест.',
  debugDistance: (label, d) => `«${label}» — расстояние ${Number(d).toFixed(2)}`,
  debugThreshold: (d) => `Порог «не узнала»: ${Number(d).toFixed(2)}`,
};

// Работа без интернета и установка (src/pwa.js). Окно «Для родителей» — на «вы».
const PWA_TEXTS_RU = {
  preparing: 'Готовим приложение к работе без интернета…',
  ready: 'Можно заниматься без интернета',
  failed: 'Без интернета приложение пока не работает: не все файлы загрузились. Обновите страницу.',
  update: 'Есть обновление',
  updateButton: 'Обновить',
  installHeading: 'Установка',
  installText:
    'Приложение можно установить на устройство, как обычное. После первого открытия оно ' +
    'работает без интернета. Видео с камеры по-прежнему не покидает устройство.',
  installButton: 'Установить приложение',
  installIos: 'На iPhone и iPad: нажмите «Поделиться», затем «На экран “Домой”».',
  installUnavailable: 'Кнопка установки появляется в браузерах Chrome и Edge.',
  installed: 'Приложение установлено.',
};

// Напоминания о камере и положении руки (коды — src/reminders.js).
const REMINDER_TEXTS_RU = {
  SHOW_HAND: 'Покажи руку в кадр',
  MOVE_CLOSER: 'Приблизь руку',
  HOLD_STILL: 'Держи позу секунду',
  ADD_LIGHT: 'Включи свет спереди',
};

// Сообщения о камере (src/camera-session.js). Общие для главной и урока.
const CAMERA_TEXTS_RU = {
  INSECURE_CONTEXT: 'Камера доступна только на localhost или по HTTPS.',
  NOT_SUPPORTED: 'Этот браузер не поддерживает доступ к камере.',
  PERMISSION_DENIED: 'Нет доступа к камере. Разрешите его в настройках браузера.',
  NO_CAMERA: 'Камера не найдена.',
  CAMERA_BUSY: 'Камера занята другим приложением.',
  UNKNOWN: 'Не удалось включить камеру.',
  requesting: 'Запрашиваем доступ к камере…',
  loadingModel: 'Камера включена. Загружаем модель руки…',
  on: 'Камера включена.',
  off: 'Камера выключена.',
  switchingToCpu: 'Камера включена. Переключаем распознавание на процессор…',
  modelFailed: 'Камера включена, но модель руки не загрузилась.',
  detectFailed: 'Не удалось распознать руку. Обновите страницу.',
};

// Языки главной страницы: русский и казахский (src/texts-kk.js).
// Наборы ниже — «живые»: модули читают из них при каждом показе текста,
// а applyTexts(lang) подменяет их содержимое при смене языка (src/i18n.js).
// Урок (lesson.html) — только на русском: его тексты проверены носителем РЖЯ.
export const TEXT_SETS = {
  ru: {
    home: HOME_TEXTS_RU,
    signs: SIGNS_TEXTS_RU,
    pwa: PWA_TEXTS_RU,
    reminders: REMINDER_TEXTS_RU,
    camera: CAMERA_TEXTS_RU,
  },
  kk: {
    home: HOME_TEXTS_KK,
    signs: SIGNS_TEXTS_KK,
    pwa: PWA_TEXTS_KK,
    reminders: REMINDER_TEXTS_KK,
    camera: CAMERA_TEXTS_KK,
  },
};

export const HOME_TEXTS = { ...HOME_TEXTS_RU };
export const SIGNS_TEXTS = { ...SIGNS_TEXTS_RU };
export const PWA_TEXTS = { ...PWA_TEXTS_RU };
export const REMINDER_TEXTS = { ...REMINDER_TEXTS_RU };
export const CAMERA_TEXTS = { ...CAMERA_TEXTS_RU };

export function applyTexts(lang) {
  const set = TEXT_SETS[lang] ?? TEXT_SETS.ru;
  Object.assign(HOME_TEXTS, set.home);
  Object.assign(SIGNS_TEXTS, set.signs);
  Object.assign(PWA_TEXTS, set.pwa);
  Object.assign(REMINDER_TEXTS, set.reminders);
  Object.assign(CAMERA_TEXTS, set.camera);
}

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
