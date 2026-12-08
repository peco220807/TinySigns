// Главная страница: приветствие, прогресс, вкладки «Буквы», «Слова по
// буквам», «Слова» (анонс) и «Видеоуроки» (анонс), камера с результатом модели в реальном времени, персонаж — кот Тони, альбом
// наклеек, блок «Повторить» и зона «Для родителей». Язык — русский или
// казахский, кнопка рядом с «Для родителей» (src/i18n.js).
// Приложение не оценивает правильность жеста: страница показывает только,
// что считает модель, и напоминания о камере и положении руки. Наклейка —
// когда модель распознала нужную букву.

import { createCameraSession, CAMERA_MESSAGES, setStatus } from './camera-session.js';
import { drawHand, drawHands } from './hands.js';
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
import { HOME_TEXTS as T, PWA_TEXTS, REMINDER_TEXTS, SIGNS_TEXTS } from './texts.js';
import { createSignsTab } from './signs-tab.js';
import { initPwa, refreshPwaTexts } from './pwa.js';
import { currentLang, loadLang, onLangChange, otherLang, setLang } from './i18n.js';
import { LANG_BUTTON } from './texts-kk.js';
import {
  HAND_LOST_GRACE_MS,
  MODEL_MIN_CONFIDENCE,
  MODEL_RESULT_UPDATE_MS,
  MODEL_SMOOTHING_FRAMES,
  RECOGNITION_REARM_MS,
  REMINDERS,
  SUCCESS_HOLD_MS,
} from './config.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug'); // ?debug — панель отладки модели

// Наклейки альбома: по одной на букву (только украшение, без смысла для жеста).
const STICKERS = [...'🦊🐻🐼🐨🐯🦁🐸🐵🐧🐤🦉🐙🦋🐞🐢🐳🦄🐰🐱🐶🌈⭐🍓🍉🚀'];
const stickerFor = (letter) => STICKERS[STATIC_LETTERS.indexOf(letter) % STICKERS.length];

let camera = null; // createCameraSession, см. конец файла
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
loadLang(storage); // до первой отрисовки текстов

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
  mode: 'letters', // letters | words (слова по буквам) | signs (слова) | video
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
  if (state.mode !== 'words') return null; // «Слова» и «Видеоуроки» — без цели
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
  lastSeesAt = -Infinity;
  recognizer?.reset();
  renderTargetHint(null);
}

// Модель букв (public/models/letter-model.json). Адрес ?stub — заглушка для
// разработки интерфейса без модели. Если модель не загрузилась, страница
// пишет об этом и ничего не распознаёт: заглушка молча не подставляется.
let recognizer = null;
let modelState = 'loading'; // loading | ready | failed

async function initRecognizer() {
  if (params.has('stub')) {
    recognizer = createStubRecognizer({ getTarget: currentTarget });
    modelState = 'ready';
    return;
  }
  try {
    recognizer = createLetterRecognizer(await loadLetterModel(), { smoothingFrames: MODEL_SMOOTHING_FRAMES });
    recognizer.swapHands = $('debug-swap').checked;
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

  const signLines = signsTab?.total ? [T.progressSigns(s.signs, signsTab.total)] : [];
  $('parents-progress').replaceChildren(
    ...[T.progressLetters(s.letters), T.progressWords(s.words), ...signLines, T.progressStreak(s.streak)].map((text) => {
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

// Строка под словом хранится как функция, чтобы после смены языка
// перевести уже показанный текст.
let wordStatus = null;
function showWordStatus(text) {
  wordStatus = text;
  setStatus($('word-status'), text ? text() : '');
}

function selectWord(index) {
  state.mode = 'words';
  state.wordIndex = (index + words.length) % words.length;
  state.wordPos = 0;
  showWordStatus(null);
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
    showWordStatus(() => T.wordPassed(word));
    mascot.celebrate(T.cheerWord(word), 2500);
    burstAt($('word'), 140);
  } else {
    showWordStatus(() => T.wordLetterRecognized(letter));
    mascot.celebrate(T.cheerModelSaw(letter), 1200);
  }
  startVisit();
}

// --- Переключение режимов ---------------------------------------------------

// --- Вкладки «Слова» и «Видеоуроки»: пока анонсы ----------------------------

const VIDEO_LESSONS = 3; // карточки-заглушки, видео снимем позже

function renderVideoList() {
  $('video-list').replaceChildren(
    ...Array.from({ length: VIDEO_LESSONS }, (_, i) => {
      const card = document.createElement('div');
      card.className = 'video-card';
      card.innerHTML =
        '<button type="button" class="video-play" disabled><span aria-hidden="true">▶</span></button>' +
        '<span class="video-title"></span><span class="soon-tag"></span>';
      const play = card.querySelector('.video-play');
      play.setAttribute('aria-label', T.videoPlay);
      play.title = T.videoPlay;
      card.querySelector('.video-title').textContent = T.videoLesson(i + 1);
      card.querySelector('.soon-tag').textContent = T.videoSoon;
      return card;
    }),
  );
}

function selectInfoMode(mode) {
  state.mode = mode;
  renderMode();
  startVisit(); // цели нет: визит не начинается
}

// --- Вкладка «Слова»: жесты целых слов (src/signs-tab.js) -------------------

const signsTab = createSignsTab({
  $,
  progress,
  mascot,
  burstAt,
  isCameraOn: () => cameraOn,
  onProgress: renderProgress,
  debug: DEBUG,
});

// --- Переключение режимов ---------------------------------------------------

const MODE_PANELS = { letters: 'letters-mode', words: 'words-mode', signs: 'signs-mode', video: 'video-mode' };

let shownMode = null;

function renderMode() {
  if (shownMode === 'signs' && state.mode !== 'signs') signsTab.leave();
  if (state.mode === 'signs' && shownMode !== 'signs') signsTab.enter();
  shownMode = state.mode;
  // Жесты слов — две руки; буквы — одна, чтобы вторая рука не мешала модели букв.
  camera?.setNumHands(state.mode === 'signs' ? 2 : 1);
  for (const [mode, id] of Object.entries(MODE_PANELS)) $(id).hidden = state.mode !== mode;
  for (const b of $('mode-switch').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
  }
  if (state.mode === 'letters') renderLetters();
  else if (state.mode === 'words') renderWord();
  renderTargetHint(lastPrediction);
}

for (const b of $('mode-switch').querySelectorAll('button')) {
  b.addEventListener('click', () => {
    const mode = b.dataset.mode;
    if (mode === state.mode) return;
    if (mode === 'letters') selectLetter(STATIC_LETTERS[state.letterIndex]);
    else if (mode === 'words') selectWord(state.wordIndex);
    else selectInfoMode(mode);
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
let lastSeesAt = -Infinity;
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
  renderTargetHint(prediction);
  renderDebug(prediction);
}

// Подсказка «Нужна: О · Модель видит: Е» — только факты, без оценки жеста.
function renderTargetHint(prediction) {
  const target = currentTarget();
  $('target-hint').hidden = !target;
  if (!target) return;
  $('target-need').textContent = T.targetNeed(target);
  const sees = cameraOn && modelState === 'ready' && prediction ? T.targetSees(prediction.letter) : '';
  $('target-sees').textContent = sees;
  $('target-sees').hidden = !sees;
}

// Панель ?debug: три самые вероятные буквы и метка руки MediaPipe.
function renderDebug(prediction) {
  if (!DEBUG) return;
  const top = prediction?.top ?? (prediction ? [{ letter: prediction.letter, p: prediction.confidence }] : []);
  $('debug-top').replaceChildren(
    ...top.map(({ letter, p }) => {
      const li = document.createElement('li');
      li.textContent = `${letter} — ${Math.round(p * 100)}%`;
      return li;
    }),
  );
  $('debug-hand').textContent = T.debugHand(prediction?.label);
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

// Вкладка «Слова»: обе руки на разметке, строка результата — ответ модели слов.
function onSignsFrame(result, ctx, now) {
  drawHands(ctx, result.landmarks);
  const landmarks = result.landmarks[0] ?? null;
  measureBrightness(now);
  const code = reminders.push({ landmarks, brightness }, now);
  const reminder = reminderStabilizer.push(code ?? 'NONE', code, now);
  const shown = signsTab.onFrame(result, now, video);
  if (!signsTab.recording) {
    mascot.setBase(baseMood({ cameraOn, reminder }), reminder ? REMINDER_TEXTS[reminder] : T.mascotWatching);
  }
  if (now - lastResultAt < MODEL_RESULT_UPDATE_MS) return;
  lastResultAt = now;
  $('model-result').textContent = shown?.text ?? '';
  $('confidence-bar').style.width = `${Math.round((shown?.confidence ?? 0) * 100)}%`;
  if (DEBUG) {
    const lines = signsTab.debugLines();
    $('debug-top').replaceChildren(
      ...(lines?.top ?? []).map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }),
    );
    $('debug-hand').textContent = lines?.threshold ?? '';
  }
}

function onFrame(result, ctx, now) {
  cameraOn = true;
  if (state.mode === 'signs') {
    onSignsFrame(result, ctx, now);
    return;
  }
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

  // Повторная реакция: после распознавания модель перестала видеть букву
  // дольше RECOGNITION_REARM_MS — следующее распознавание снова засчитается
  // (наклейка уже есть, поэтому Тони просто скажет, что модель увидела букву).
  if (sees) lastSeesAt = now;
  else if (visit.recognized && now - lastSeesAt > RECOGNITION_REARM_MS) recognizedTracker.reset();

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
  signsTab.onStop();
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
  renderDebug(null);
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

// --- Язык: РУС / ҚАЗ ---------------------------------------------------------

function renderLangButton() {
  const lang = currentLang();
  const b = LANG_BUTTON[lang];
  document.documentElement.lang = lang;
  $('lang-toggle').textContent = b.text;
  $('lang-toggle').title = b.title;
  $('lang-toggle').setAttribute('aria-label', b.title);
  $('lang-toggle').lang = otherLang(lang);
}

$('lang-toggle').addEventListener('click', () => setLang(otherLang(), storage));

onLangChange(() => {
  renderLangButton();
  fillStaticTexts();
  renderVideoList();
  renderGreeting();
  renderProgress();
  renderMode();
  renderRepeat();
  renderLetters(); // скрытые вкладки тоже: их тексты не должны остаться на прошлом языке
  renderWord();
  signsTab.relabel();
  camera?.refreshStatus();
  showWordStatus(wordStatus);
  mascot.stopCelebrating(); // реплика праздника была на прошлом языке
  refreshPwaTexts();
  if (!$('storage-warning').hidden) showStorageWarning();
  if (!cameraOn) mascot.setBase('idle', T.mascotStart);
  lastResultAt = -Infinity; // строка результата обновится со следующим кадром
  if (!cameraOn) $('model-result').textContent = '';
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
  $('mode-switch').querySelector('[data-mode="signs"]').textContent = T.modeSigns;
  $('mode-switch').querySelector('[data-mode="video"]').textContent = T.modeVideo;
  set('signs-heading', SIGNS_TEXTS.heading);
  set('signs-note', SIGNS_TEXTS.note);
  set('sign-demo-note', SIGNS_TEXTS.demoNote);
  set('sign-record', SIGNS_TEXTS.record);
  set('sign-watch', SIGNS_TEXTS.watch);
  set('sign-album-heading', SIGNS_TEXTS.albumHeading);
  set('signs-info', SIGNS_TEXTS.info);
  set('video-heading', T.videoHeading);
  set('video-text', T.videoText);
  set('debug-heading', T.debugHeading);
  set('debug-top-label', T.debugTop);
  set('debug-swap-label', T.debugSwap);
  set('letters-prompt', T.lettersPrompt);
  $('letter-picker').setAttribute('aria-label', T.letterPickerLabel);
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
  set('lesson-link', T.lessonLink);
  set('parents-heading', T.parentsHeading);
  set('parents-progress-heading', T.parentsProgressHeading);
  set('parents-model-heading', T.parentsModelHeading);
  set('parents-model-text', T.parentsModelText);
  set('parents-model-info', T.modelInfo);
  set('parents-privacy-heading', T.parentsPrivacyHeading);
  set('privacy', T.privacy);
  set('install-heading', PWA_TEXTS.installHeading);
  set('install-text', PWA_TEXTS.installText);
  set('reset-progress', T.resetProgress);
  set('parents-close', T.close);
}

$('model-info-toggle').addEventListener('click', () => {
  const open = $('model-info').hidden;
  $('model-info').hidden = !open;
  $('model-info-toggle').setAttribute('aria-expanded', String(open));
});

$('model-debug').hidden = !DEBUG;
$('debug-swap').addEventListener('change', (e) => {
  if (recognizer && 'swapHands' in recognizer) recognizer.swapHands = e.target.checked;
  lastPrediction = null;
});

renderLangButton();
fillStaticTexts();
$('status').textContent = CAMERA_MESSAGES.off;
renderVideoList();
renderGreeting();
renderProgress();
renderMode();
renderRepeat();
mascot.setBase('idle', T.mascotStart);
startVisit();
initRecognizer();
initPwa({
  statusEl: $('offline-status'),
  update: { bar: $('update-bar'), text: $('update-text'), button: $('update-button') },
  install: { button: $('install-app'), hint: $('install-hint') },
});

camera = createCameraSession({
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
