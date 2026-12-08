// Главная страница: приветствие, прогресс, режимы «Буквы» и «Слова»,
// камера с результатом модели в реальном времени и блок «Повторить».
// Приложение не оценивает правильность жеста: страница показывает только,
// что считает модель, и напоминания о камере и положении руки.

import { createCameraSession, CAMERA_MESSAGES, setStatus } from './camera-session.js';
import { drawHand } from './hands.js';
import { createStorage } from './storage.js';
import { createProgress } from './progress.js';
import { createStubRecognizer } from './recognizer-stub.js';
import { createLetterRecognizer, loadLetterModel } from './letter-model.js';
import { createReminders, meanLuma } from './reminders.js';
import { createStabilizer } from './stable.js';
import { createSuccessTracker } from './lesson.js';
import { STATIC_LETTERS, isHardLetter, isValidWord } from './letters.js';
import { WORDS } from './words.js';
import { HOME_TEXTS as T, REMINDER_TEXTS } from './texts.js';
import {
  HAND_LOST_GRACE_MS,
  MODEL_MIN_CONFIDENCE,
  MODEL_RESULT_UPDATE_MS,
  MODEL_SMOOTHING_FRAMES,
  REMINDERS,
  SUCCESS_HOLD_MS,
} from './config.js';

const $ = (id) => document.getElementById(id);

// --- Хранилище и прогресс ---------------------------------------------------

const storage = createStorage(undefined, { onFallback: showStorageWarning });
const progress = createProgress(storage);

function showStorageWarning() {
  $('storage-warning').textContent = T.storageUnavailable;
  $('storage-warning').hidden = false;
}
if (!storage.persistent) showStorageWarning();

const words = WORDS.filter((w) => {
  if (isValidWord(w)) return true;
  console.warn(`src/words.js: слово «${w}» пропущено — в нём есть недопустимые буквы`);
  return false;
});

// --- Состояние тренировки --------------------------------------------------

const state = {
  mode: 'letters',
  letterIndex: 0,
  wordIndex: 0,
  wordPos: 0, // номер текущей буквы в слове; = длине слова — слово пройдено
};

// Визит — время, пока ученик тренирует одну букву. Итог визита идёт в
// статистику для «Повторить», только если в это время работала камера.
let visit = null;
const practiceTracker = createSuccessTracker(SUCCESS_HOLD_MS); // рука в кадре
const recognizedTracker = createSuccessTracker(SUCCESS_HOLD_MS); // модель видит букву

function currentTarget() {
  if (state.mode === 'letters') return STATIC_LETTERS[state.letterIndex];
  const word = words[state.wordIndex];
  return word?.[state.wordPos] ?? null;
}

function finishVisit() {
  if (visit?.seen) {
    progress.recordVisit(visit.letter, { recognized: visit.recognized, practiced: visit.practiced });
    renderRepeat();
  }
  visit = null;
}

function startVisit() {
  finishVisit();
  const letter = currentTarget();
  visit = letter ? { letter, seen: false, practiced: false, recognized: false } : null;
  practiceTracker.reset();
  recognizedTracker.reset();
  recognizer?.reset();
}

// Модель букв (public/models/letter-model.json). Адрес ?stub — заглушка для
// разработки интерфейса без модели. Если модель не загрузилась, страница
// пишет об этом и ничего не распознаёт: заглушка молча не подставляется.
let recognizer = null;
let modelState = 'loading'; // loading | ready | failed

async function initRecognizer() {
  if (new URLSearchParams(location.search).has('stub')) {
    recognizer = createStubRecognizer({ getTarget: currentTarget });
    modelState = 'ready';
    return;
  }
  try {
    recognizer = createLetterRecognizer(await loadLetterModel(), { smoothingFrames: MODEL_SMOOTHING_FRAMES });
    modelState = 'ready';
  } catch (err) {
    console.error(err);
    modelState = 'failed';
    $('model-result').textContent = T.modelFailed;
  }
}

// --- Шапка: приветствие и прогресс ------------------------------------------

function renderGreeting() {
  $('greeting').textContent = progress.name ? T.greeting(progress.name) : T.greetingNoName;
  $('name-form').hidden = Boolean(progress.name);
}

function renderProgress() {
  const s = progress.summary();
  const items = $('progress');
  items.setAttribute('aria-label', T.progressLabel);
  items.querySelector('[data-progress="letters"]').textContent = T.progressLetters(s.letters);
  items.querySelector('[data-progress="words"]').textContent = T.progressWords(s.words);
  items.querySelector('[data-progress="streak"]').textContent = T.progressStreak(s.streak);
}

$('name-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('name-input').value.trim();
  if (!name) return;
  progress.setName(name);
  renderGreeting();
});

// --- Режим «Буквы» ----------------------------------------------------------

function letterButton(letter, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'letter-button';
  b.dataset.letter = letter;
  b.addEventListener('click', onClick);
  return b;
}

// Подпись кнопки: буква и пометки текстом (не только цветом).
function labelLetterButton(b, letter) {
  const marks = [];
  if (isHardLetter(letter)) marks.push(T.hardLetter);
  if (progress.isLetterPracticed(letter)) marks.push(T.practicedMark);
  b.textContent = letter;
  b.classList.toggle('hard', isHardLetter(letter));
  b.classList.toggle('passed', progress.isLetterPracticed(letter));
  b.setAttribute('aria-label', marks.length ? `${letter}, ${marks.join(', ')}` : letter);
}

const picker = $('letter-picker');
picker.setAttribute('aria-label', T.letterPickerLabel);
for (const letter of STATIC_LETTERS) {
  picker.append(letterButton(letter, () => selectLetter(letter)));
}

function renderLetters() {
  const letter = STATIC_LETTERS[state.letterIndex];
  $('current-letter').textContent = letter;
  $('current-letter-hard').textContent = T.hardLetterNote;
  $('current-letter-hard').hidden = !isHardLetter(letter);
  for (const b of picker.children) {
    labelLetterButton(b, b.dataset.letter);
    b.setAttribute('aria-pressed', String(b.dataset.letter === letter));
  }
}

function selectLetter(letter) {
  state.mode = 'letters';
  state.letterIndex = STATIC_LETTERS.indexOf(letter);
  renderMode();
  startVisit();
}

$('next-letter').addEventListener('click', () => {
  selectLetter(STATIC_LETTERS[(state.letterIndex + 1) % STATIC_LETTERS.length]);
});

// --- Режим «Слова» ----------------------------------------------------------

function renderWord() {
  const word = words[state.wordIndex] ?? '';
  const el = $('word');
  el.replaceChildren(
    ...[...word].map((letter, i) => {
      const span = document.createElement('span');
      span.textContent = letter;
      span.className = 'word-letter';
      span.classList.toggle('hard', isHardLetter(letter));
      span.classList.toggle('done', i < state.wordPos);
      if (i === state.wordPos) span.setAttribute('aria-current', 'true');
      return span;
    }),
  );
  el.setAttribute('aria-label', word);
  const done = state.wordPos >= word.length;
  $('word-progress').textContent = done ? '' : T.wordProgress(state.wordPos + 1, word.length);
  $('hard-legend').hidden = ![...word].some(isHardLetter);
  $('next-word').hidden = !done;
  $('skip-word').hidden = done;
}

function selectWord(index) {
  state.mode = 'words';
  state.wordIndex = (index + words.length) % words.length;
  state.wordPos = 0;
  setStatus($('word-status'), '');
  renderMode();
  startVisit();
}

$('skip-word').addEventListener('click', () => selectWord(state.wordIndex + 1));
$('next-word').addEventListener('click', () => selectWord(state.wordIndex + 1));

// Модель распознала текущую букву слова: переходим к следующей.
function advanceWord(letter) {
  const word = words[state.wordIndex];
  finishVisit();
  state.wordPos += 1;
  if (state.wordPos >= word.length) {
    progress.markWordPassed(word);
    renderProgress();
    setStatus($('word-status'), T.wordPassed(word));
  } else {
    setStatus($('word-status'), T.wordLetterRecognized(letter));
  }
  renderWord();
  startVisit();
}

// --- Переключение режимов ---------------------------------------------------

function renderMode() {
  $('letters-mode').hidden = state.mode !== 'letters';
  $('words-mode').hidden = state.mode !== 'words';
  for (const b of $('mode-switch').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
  }
  if (state.mode === 'letters') renderLetters();
  else renderWord();
}

for (const b of $('mode-switch').querySelectorAll('button')) {
  b.addEventListener('click', () => {
    if (b.dataset.mode === state.mode) return;
    if (b.dataset.mode === 'letters') selectLetter(STATIC_LETTERS[state.letterIndex]);
    else selectWord(state.wordIndex);
  });
}

// --- Блок «Повторить» -------------------------------------------------------

function renderRepeat() {
  const list = progress.repeatList();
  const box = $('repeat-list');
  box.replaceChildren(
    ...list.map(({ letter }) => {
      const b = letterButton(letter, () => selectLetter(letter));
      labelLetterButton(b, letter);
      return b;
    }),
  );
  $('repeat-empty').hidden = list.length > 0;
}

// --- Камера, модель, напоминания --------------------------------------------

const video = $('camera');
const reminders = createReminders(REMINDERS);
const reminderStabilizer = createStabilizer();
const lumaCanvas = document.createElement('canvas');
lumaCanvas.width = 32;
lumaCanvas.height = 24;
const lumaCtx = lumaCanvas.getContext('2d', { willReadFrequently: true });
let brightness = null;
let lastLumaAt = -Infinity;
let lastResultAt = -Infinity;
let lastReminder;
let lastHandAt = -Infinity;
let lastPrediction = null;

function measureBrightness(now) {
  if (now - lastLumaAt < REMINDERS.brightnessEveryMs) return;
  lastLumaAt = now;
  lumaCtx.drawImage(video, 0, 0, lumaCanvas.width, lumaCanvas.height);
  brightness = meanLuma(lumaCtx.getImageData(0, 0, lumaCanvas.width, lumaCanvas.height).data);
}

function showModelResult(prediction, now, force = false) {
  if (!force && now - lastResultAt < MODEL_RESULT_UPDATE_MS) return;
  lastResultAt = now;
  if (modelState !== 'ready') {
    $('model-result').textContent = modelState === 'loading' ? T.modelLoading : T.modelFailed;
    return;
  }
  $('model-result').textContent = prediction
    ? T.modelResult(prediction.letter, Math.round(prediction.confidence * 100))
    : T.modelNoResult;
}

function showReminder(code) {
  if (code === lastReminder) return;
  lastReminder = code;
  $('reminder').textContent = code ? REMINDER_TEXTS[code] : '';
}

function onFrame(result, ctx, now) {
  const landmarks = result.landmarks[0] ?? null;
  drawHand(ctx, landmarks);

  measureBrightness(now);
  const code = reminders.push({ landmarks, brightness }, now);
  showReminder(reminderStabilizer.push(code ?? 'NONE', code, now));

  // Короткая потеря руки (до HAND_LOST_GRACE_MS) — рука всё ещё в кадре,
  // остаётся последний ответ модели.
  if (landmarks) lastHandAt = now;
  const handPresent = Boolean(landmarks) || now - lastHandAt <= HAND_LOST_GRACE_MS;
  let prediction;
  if (!recognizer) prediction = null;
  else if (landmarks) prediction = lastPrediction = recognizer.recognize(result);
  else if (handPresent) prediction = lastPrediction;
  else prediction = lastPrediction = recognizer.recognize(null);
  showModelResult(prediction, now);

  if (!visit) return;
  visit.seen = true;

  if (practiceTracker.push(handPresent, now)) {
    visit.practiced = true;
    progress.markLetterPracticed(visit.letter);
    renderProgress();
    if (state.mode === 'letters') renderLetters();
  }

  const sees = prediction?.letter === visit.letter && prediction.confidence >= MODEL_MIN_CONFIDENCE;
  if (recognizedTracker.push(sees, now)) {
    visit.recognized = true;
    if (state.mode === 'words') advanceWord(visit.letter);
  }
}

function onStop() {
  reminders.reset();
  reminderStabilizer.reset();
  practiceTracker.reset();
  recognizedTracker.reset();
  recognizer?.reset();
  brightness = null;
  lastHandAt = -Infinity;
  lastPrediction = null;
  showReminder(null);
  $('model-result').textContent = '';
  startVisit(); // итог текущего визита записывается, начинается новый
}

// --- Начальная отрисовка ----------------------------------------------------

function fillStaticTexts() {
  const set = (id, text) => ($(id).textContent = text);
  set('name-label', T.nameLabel);
  set('name-save', T.nameSave);
  set('privacy', T.privacy);
  set('mode-heading', T.modesLabel);
  $('mode-switch').setAttribute('aria-label', T.modesLabel);
  $('mode-switch').querySelector('[data-mode="letters"]').textContent = T.modeLetters;
  $('mode-switch').querySelector('[data-mode="words"]').textContent = T.modeWords;
  set('letters-prompt', T.lettersPrompt);
  set('next-letter', T.nextLetter);
  set('letters-hard-legend', T.hardLegend);
  set('word-prompt', T.wordPrompt);
  set('hard-legend', T.hardLegend);
  set('skip-word', T.skipWord);
  set('next-word', T.nextWord);
  set('repeat-heading', T.repeatHeading);
  set('repeat-note', T.repeatNote);
  set('repeat-empty', T.repeatEmpty);
  $('camera-block').setAttribute('aria-label', T.cameraLabel);
  set('experiment-badge', T.experimentBadge);
  set('model-info', T.modelInfo);
  $('model-info-toggle').setAttribute('aria-label', T.modelInfoButton);
  $('model-info-toggle').title = T.modelInfoButton;
  set('start', T.cameraStart);
  set('stop', T.cameraStop);
  set('status', CAMERA_MESSAGES.off);
  set('lesson-link', T.lessonLink);
}

$('model-info-toggle').addEventListener('click', () => {
  const open = $('model-info').hidden;
  $('model-info').hidden = !open;
  $('model-info-toggle').setAttribute('aria-expanded', String(open));
});

fillStaticTexts();
renderGreeting();
renderProgress();
renderMode();
renderRepeat();
startVisit();
initRecognizer();

createCameraSession({
  video,
  overlay: $('overlay'),
  startBtn: $('start'),
  stopBtn: $('stop'),
  statusEl: $('status'),
  onFrame,
  onStop,
});

// Уход со страницы: сохранить итог текущего визита.
window.addEventListener('pagehide', () => {
  finishVisit();
});
