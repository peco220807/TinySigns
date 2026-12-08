// Главная страница: приветствие, прогресс, режимы «Буквы» и «Слова»,
// камера с результатом модели в реальном времени, персонаж Тинка, альбом
// наклеек, блок «Повторить» и зона «Для родителей».
// Приложение не оценивает правильность жеста: страница показывает только,
// что считает модель, и напоминания о камере и положении руки. Наклейка —
// когда модель распознала нужную букву.

import { createCameraSession, CAMERA_MESSAGES, setStatus } from './camera-session.js';
import { drawHand } from './hands.js';
import { createStorage } from './storage.js';
import { createProgress } from './progress.js';
import { createStubRecognizer } from './recognizer-stub.js';
import { createLetterRecognizer, loadLetterModel } from './letter-model.js';
import { createReminders, meanLuma } from './reminders.js';
import { createStabilizer } from './stable.js';
import { createSuccessTracker } from './lesson.js';
import { baseMood, createMascot } from './mascot.js';
import { createConfetti } from './confetti.js';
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

// Наклейки альбома: по одной на букву (только украшение, без смысла для жеста).
const STICKERS = [...'🦊🐻🐼🐨🐯🦁🐸🐵🐧🐤🦉🐙🦋🐞🐢🐳🦄🐰🐱🐶🌈⭐🍓🍉🚀'];
const stickerFor = (letter) => STICKERS[STATIC_LETTERS.indexOf(letter) % STICKERS.length];

const confetti = createConfetti($('confetti'));
const mascot = createMascot($('mascot'), $('mascot-bubble'));

// Конфетти из центра элемента.
function burstAt(el, count) {
  const r = el.getBoundingClientRect();
  confetti.burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, count });
}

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
  holdSince = null;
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
  const set = (key, n, label) => {
    const li = items.querySelector(`[data-progress="${key}"]`);
    li.querySelector('.chip-value').textContent = n;
    li.setAttribute('aria-label', label(n));
    li.title = label(n);
  };
  set('letters', s.letters, T.progressLetters);
  set('words', s.words, T.progressWords);
  set('streak', s.streak, T.progressStreak);
  // Огонёк растёт с серией дней.
  items.querySelector('.flame').style.setProperty('--flame', String(Math.min(1 + s.streak * 0.12, 2)));
  $('album-count').textContent = T.albumCount(s.letters, STATIC_LETTERS.length);

  $('parents-progress').replaceChildren(
    ...[T.progressLetters(s.letters), T.progressWords(s.words), T.progressStreak(s.streak)].map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );
}

$('name-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('name-input').value.trim();
  if (!name) return;
  progress.setName(name);
  renderGreeting();
  mascot.celebrate(T.greeting(name));
});

// --- Режим «Буквы»: большая буква и альбом наклеек ---------------------------

function stickerCell(letter, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sticker';
  b.dataset.letter = letter;
  b.innerHTML = '<span class="sticker-emoji" aria-hidden="true"></span><span class="sticker-letter"></span>';
  b.addEventListener('click', onClick);
  return b;
}

// Ячейка: буква, наклейка (если есть) и пометки текстом, не только цветом.
function renderSticker(b, letter) {
  const has = progress.isLetterPracticed(letter);
  const hard = isHardLetter(letter);
  b.querySelector('.sticker-letter').textContent = hard ? `${letter}★` : letter;
  b.querySelector('.sticker-emoji').textContent = has ? stickerFor(letter) : '';
  b.classList.toggle('has', has);
  b.classList.toggle('hard', hard);
  const marks = [hard && T.hardLetter, has && T.practicedMark].filter(Boolean);
  b.setAttribute('aria-label', marks.length ? `${letter}, ${marks.join(', ')}` : letter);
}

const album = $('letter-picker');
album.setAttribute('aria-label', T.letterPickerLabel);
for (const letter of STATIC_LETTERS) album.append(stickerCell(letter, () => selectLetter(letter)));

function renderLetters() {
  const letter = STATIC_LETTERS[state.letterIndex];
  const big = $('current-letter');
  if (big.textContent !== letter) {
    big.textContent = letter;
    big.classList.remove('pop');
    void big.offsetWidth; // перезапуск анимации появления
    big.classList.add('pop');
  }
  big.classList.toggle('hard', isHardLetter(letter));
  $('current-letter-hard').textContent = `★ ${T.hardLetterNote}`;
  $('current-letter-hard').hidden = !isHardLetter(letter);
  for (const b of album.children) {
    renderSticker(b, b.dataset.letter);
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

// --- Режим «Слова»: карточки букв ------------------------------------------

function renderWord() {
  const word = words[state.wordIndex] ?? '';
  const el = $('word');
  el.replaceChildren(
    ...[...word].map((letter, i) => {
      const card = document.createElement('span');
      card.className = 'word-card';
      card.classList.toggle('hard', isHardLetter(letter));
      card.classList.toggle('done', i < state.wordPos);
      if (i === state.wordPos) card.setAttribute('aria-current', 'true');
      card.innerHTML =
        '<span class="word-card-inner"><span class="word-card-front"></span><span class="word-card-back"></span></span>';
      card.querySelector('.word-card-front').textContent = isHardLetter(letter) ? `${letter}★` : letter;
      card.querySelector('.word-card-back').textContent = letter;
      return card;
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

// Модель распознала текущую букву слова: карточка переворачивается,
// открывается следующая буква.
function advanceWord(letter) {
  const word = words[state.wordIndex];
  finishVisit();
  state.wordPos += 1;
  renderWord();
  if (state.wordPos >= word.length) {
    progress.markWordPassed(word);
    renderProgress();
    setStatus($('word-status'), T.wordPassed(word));
    mascot.celebrate(T.cheerWord(word), 2500);
    burstAt($('word'), 140);
  } else {
    setStatus($('word-status'), T.wordLetterRecognized(letter));
    mascot.celebrate(T.cheerModelSaw(letter), 1200);
  }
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
  $('repeat-list').replaceChildren(
    ...list.map(({ letter }) => {
      const b = stickerCell(letter, () => selectLetter(letter));
      renderSticker(b, letter);
      return b;
    }),
  );
  $('repeat-empty').hidden = list.length > 0;
}

// --- Камера, модель, напоминания, кольцо удержания ---------------------------

const video = $('camera');
const reminders = createReminders(REMINDERS);
const reminderStabilizer = createStabilizer();
const lumaCanvas = document.createElement('canvas');
lumaCanvas.width = 32;
lumaCanvas.height = 24;
const lumaCtx = lumaCanvas.getContext('2d', { willReadFrequently: true });
const RING = 2 * Math.PI * 34; // длина окружности кольца удержания
let brightness = null;
let lastLumaAt = -Infinity;
let lastResultAt = -Infinity;
let lastHandAt = -Infinity;
let lastPrediction = null;
let holdSince = null;
let cameraOn = false;

function measureBrightness(now) {
  if (now - lastLumaAt < REMINDERS.brightnessEveryMs) return;
  lastLumaAt = now;
  lumaCtx.drawImage(video, 0, 0, lumaCanvas.width, lumaCanvas.height);
  brightness = meanLuma(lumaCtx.getImageData(0, 0, lumaCanvas.width, lumaCanvas.height).data);
}

function showModelResult(prediction, now) {
  if (now - lastResultAt < MODEL_RESULT_UPDATE_MS) return;
  lastResultAt = now;
  const bar = $('confidence-bar');
  if (modelState !== 'ready') {
    $('model-result').textContent = modelState === 'loading' ? T.modelLoading : T.modelFailed;
    bar.style.width = '0%';
    return;
  }
  const percent = prediction ? Math.round(prediction.confidence * 100) : 0;
  $('model-result').textContent = prediction ? T.modelResult(prediction.letter, percent) : T.modelNoResult;
  bar.style.width = `${percent}%`;
}

// Кольцо удержания: сколько модель подряд видит нужную букву; полное
// кольцо — SUCCESS_HOLD_MS, тогда буква засчитывается.
function showHold(active, now) {
  if (!active) holdSince = null;
  else holdSince ??= now;
  const part = holdSince === null ? 0 : Math.min(1, (now - holdSince) / SUCCESS_HOLD_MS);
  $('hold-ring').style.strokeDashoffset = String(RING * (1 - part));
  $('hold').classList.toggle('full', part >= 1);
  $('hold').classList.toggle('active', part > 0);
}

function onFrame(result, ctx, now) {
  cameraOn = true;
  const landmarks = result.landmarks[0] ?? null;
  drawHand(ctx, landmarks);

  measureBrightness(now);
  const code = reminders.push({ landmarks, brightness }, now);
  const reminder = reminderStabilizer.push(code ?? 'NONE', code, now);
  mascot.setBase(baseMood({ cameraOn, reminder }), reminder ? REMINDER_TEXTS[reminder] : T.mascotWatching);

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

  if (!visit) {
    showHold(false, now);
    return;
  }
  visit.seen = true;
  const sees = prediction?.letter === visit.letter && prediction.confidence >= MODEL_MIN_CONFIDENCE;
  showHold(sees, now);

  // Рука в кадре нужное время — ученик пробовал (для «Повторить»: не пропуск).
  if (practiceTracker.push(handPresent, now)) visit.practiced = true;

  // Буква засчитывается и даёт наклейку, только когда модель распознала её
  // с уверенностью не ниже MODEL_MIN_CONFIDENCE SUCCESS_HOLD_MS подряд.
  if (recognizedTracker.push(sees, now)) {
    const letter = visit.letter;
    visit.recognized = true;
    const isNew = !progress.isLetterPracticed(letter);
    progress.markLetterPracticed(letter);
    renderProgress();
    const cell = album.querySelector(`[data-letter="${letter}"]`);
    if (isNew) cell?.classList.add('new');

    if (state.mode === 'words') {
      advanceWord(letter);
      return;
    }
    renderLetters();
    if (isNew) {
      mascot.celebrate(T.cheerSticker(letter));
      if (cell) burstAt(cell, 40);
    } else {
      mascot.celebrate(T.cheerModelSaw(letter), 1200);
    }
  }
}

function onStop() {
  cameraOn = false;
  reminders.reset();
  reminderStabilizer.reset();
  practiceTracker.reset();
  recognizedTracker.reset();
  recognizer?.reset();
  brightness = null;
  lastHandAt = -Infinity;
  lastPrediction = null;
  showHold(false, 0);
  $('model-result').textContent = '';
  $('confidence-bar').style.width = '0%';
  mascot.setBase('idle', T.mascotStart);
  startVisit(); // итог текущего визита записывается, начинается новый
}

// --- Зона «Для родителей» ---------------------------------------------------

const parents = $('parents');
$('parents-open').addEventListener('click', () => {
  renderProgress();
  parents.showModal();
});
$('parents-close').addEventListener('click', () => parents.close());
$('reset-progress').addEventListener('click', () => {
  if (!confirm(T.resetConfirm)) return;
  progress.reset();
  renderGreeting();
  renderProgress();
  renderMode();
  renderRepeat();
  parents.close();
});

// --- Начальная отрисовка ----------------------------------------------------

function fillStaticTexts() {
  const set = (id, text) => ($(id).textContent = text);
  document.title = `${T.appName} — ${T.tagline}`;
  set('app-name', T.appName);
  set('tagline', T.tagline);
  set('parents-open', T.parentsButton);
  set('name-label', T.nameLabel);
  set('name-save', T.nameSave);
  set('mode-heading', T.modesLabel);
  $('mode-switch').setAttribute('aria-label', T.modesLabel);
  $('mode-switch').querySelector('[data-mode="letters"]').textContent = T.modeLetters;
  $('mode-switch').querySelector('[data-mode="words"]').textContent = T.modeWords;
  set('letters-prompt', T.lettersPrompt);
  set('next-letter-text', T.nextLetter);
  $('next-letter').title = T.nextLetter;
  set('album-heading', T.albumHeading);
  set('album-note', T.albumNote(String(SUCCESS_HOLD_MS / 1000).replace('.', ',')));
  set('letters-hard-legend', T.hardLegend);
  set('word-prompt', T.wordPrompt);
  set('hard-legend', T.hardLegend);
  set('skip-word', T.skipWord);
  set('next-word', T.nextWord);
  set('repeat-heading', T.repeatHeading);
  set('repeat-note', T.repeatNote);
  set('repeat-empty', T.repeatEmpty);
  $('camera-block').setAttribute('aria-label', T.cameraLabel);
  $('hold').setAttribute('aria-label', T.holdLabel);
  set('experiment-badge', T.experimentBadge);
  set('model-info', T.modelInfo);
  $('model-info-toggle').setAttribute('aria-label', T.modelInfoButton);
  $('model-info-toggle').title = T.modelInfoButton;
  $('mascot').setAttribute('aria-label', T.mascotName);
  set('start', T.cameraStart);
  set('stop', T.cameraStop);
  set('status', CAMERA_MESSAGES.off);
  set('lesson-link', T.lessonLink);
  set('parents-heading', T.parentsHeading);
  set('parents-progress-heading', T.parentsProgressHeading);
  set('parents-model-heading', T.parentsModelHeading);
  set('parents-model-text', T.parentsModelText);
  set('parents-model-info', T.modelInfo);
  set('parents-privacy-heading', T.parentsPrivacyHeading);
  set('privacy', T.privacy);
  set('reset-progress', T.resetProgress);
  set('parents-close', T.close);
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
mascot.setBase('idle', T.mascotStart);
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
