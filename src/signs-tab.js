// Вкладка «Слова»: жесты целых слов. Выбор слова, «Посмотреть жест»
// (анимация точками), «Покажи жест» (отсчёт 3-2-1 и запись 4 секунды
// только точек рук), ответ модели слов и альбом наклеек за жесты.
// Приложение не оценивает жест: страница пишет, что считает модель.
// Видео не записывается: кадры с точками живут в памяти до ответа модели.

import { classifySequence, frameFromResult, loadWordModel, sequenceFeatures } from './word-model.js';
import { createSignRecorder } from './sign-recorder.js';
import { SLOW_SPEED, loadWordDemo, playSignDemo } from './sign-demo.js';
import { signLabel, sortSigns } from './signs.js';
import { SIGNS_TEXTS as S } from './texts.js';
import { SIGN_COUNTDOWN_MS, SIGN_MIN_HAND_FRAMES, SIGN_RECORD_MS } from './config.js';

// Наклейки за жесты — свои, не как у букв (только украшение).
const STICKERS = [...'🐝🦒🦓🐘🦔🦦🦩🐬🦜🐠🦚🐊🦭🐌🦥🐮🐷🐹🐣🦕🍒'];

export function createSignsTab({ $, progress, mascot, burstAt, isCameraOn, onProgress, debug = false }) {
  let model = null;
  let modelState = 'idle'; // idle | loading | ready | failed
  let demo = null;
  let words = [];
  let index = 0;
  let player = null;
  let slow = false; // «Медленно»: запоминается, пока открыта страница
  let lastResult = null;
  const recorder = createSignRecorder({ countdownMs: SIGN_COUNTDOWN_MS, recordMs: SIGN_RECORD_MS });
  const stickerFor = (word) => STICKERS[Math.max(0, words.indexOf(word)) % STICKERS.length];
  const current = () => words[index] ?? null;

  // Строка состояния: текст или функция, которая его строит. Функция
  // запоминается, чтобы после смены языка перевести уже показанный текст.
  let status = '';
  function setStatus(text) {
    status = text;
    $('sign-status').textContent = typeof text === 'function' ? text() : text;
  }

  // --- Загрузка модели и анимации (при первом входе на вкладку) -------------
  async function load() {
    if (modelState !== 'idle') return;
    modelState = 'loading';
    setStatus(() => S.modelLoading);
    try {
      model = await loadWordModel();
      words = sortSigns(model.words);
      modelState = 'ready';
      setStatus('');
    } catch (err) {
      console.error(err);
      modelState = 'failed';
      setStatus(() => S.modelFailed);
    }
    try {
      demo = await loadWordDemo();
    } catch (err) {
      console.error(err);
      demo = null;
    }
    render();
  }

  // --- Альбом наклеек: он же выбор слова -------------------------------------
  function renderAlbum() {
    const album = $('sign-album');
    album.setAttribute('aria-label', S.pickerLabel);
    if (album.children.length !== words.length) {
      album.replaceChildren(
        ...words.map((word) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sticker sign-sticker';
          b.dataset.word = word;
          b.innerHTML = '<span class="sticker-emoji" aria-hidden="true"></span><span class="sticker-letter"></span>';
          b.querySelector('.sticker-letter').textContent = signLabel(word);
          b.addEventListener('click', () => select(word));
          return b;
        }),
      );
    }
    for (const b of album.children) {
      const word = b.dataset.word;
      const has = progress.isSignRecognized(word);
      b.querySelector('.sticker-emoji').textContent = has ? stickerFor(word) : '';
      b.classList.toggle('has', has);
      b.setAttribute('aria-pressed', String(word === current()));
    }
    const n = words.filter((w) => progress.isSignRecognized(w)).length;
    $('sign-album-count').textContent = words.length ? S.albumCount(n, words.length) : '';
  }

  function render() {
    const word = current();
    $('sign-current').textContent = word ? S.current(signLabel(word)) : '';
    $('sign-watch').hidden = !demo?.words?.[word];
    $('sign-record').disabled = modelState !== 'ready' || recorder.state !== 'idle';
    renderAlbum();
  }

  function select(word) {
    index = Math.max(0, words.indexOf(word));
    cancelRecording();
    lastResult = null;
    setStatus('');
    if (player) showDemo(); // анимация открыта — показываем новое слово
    render();
  }

  // --- «Посмотреть жест» -----------------------------------------------------
  function hideDemo() {
    player?.stop();
    player = null;
    $('sign-demo-box').hidden = true;
    $('sign-watch').textContent = S.watch;
    $('sign-watch').setAttribute('aria-expanded', 'false');
  }

  function showDemo() {
    const entry = demo?.words?.[current()];
    player?.stop();
    player = null;
    if (!entry) {
      setStatus(() => S.demoFailed);
      return;
    }
    $('sign-demo-box').hidden = false;
    player = playSignDemo($('sign-demo'), entry, demo.fps, { speed: slow ? SLOW_SPEED : 1 });
    $('sign-watch').textContent = S.watchHide;
    $('sign-watch').setAttribute('aria-expanded', 'true');
  }

  $('sign-watch').addEventListener('click', () => (player ? hideDemo() : showDemo()));

  $('sign-slow').textContent = S.slow;
  $('sign-slow').addEventListener('click', () => {
    slow = !slow;
    $('sign-slow').setAttribute('aria-pressed', String(slow));
    player?.setSpeed(slow ? SLOW_SPEED : 1);
  });

  // --- «Покажи жест»: отсчёт, запись, ответ модели ---------------------------
  $('sign-record').addEventListener('click', () => {
    if (modelState !== 'ready' || recorder.state !== 'idle') return;
    if (!isCameraOn()) {
      setStatus(() => S.needCamera);
      return;
    }
    lastResult = null;
    setStatus('');
    recorder.start(performance.now());
    render();
  });

  function cancelRecording() {
    recorder.cancel();
    $('sign-countdown').hidden = true;
    showRing(0);
  }

  // Кольцо на камере во время записи (то же, что удержание у букв).
  const RING = 2 * Math.PI * 34;
  function showRing(part) {
    $('hold-ring').style.strokeDashoffset = String(RING * (1 - part));
    $('hold').classList.toggle('active', part > 0);
    $('hold').classList.remove('full');
  }

  function finish({ frames, handFrames }) {
    $('sign-countdown').hidden = true;
    showRing(0);
    const target = current();
    if (handFrames < SIGN_MIN_HAND_FRAMES) {
      lastResult = { get text() { return S.noHands; }, confidence: 0 };
      setStatus(() => `${S.noHands}. ${S.again}`);
      render();
      return;
    }
    const res = classifySequence(model, sequenceFeatures(frames));
    // text — геттер: строка результата всегда на текущем языке.
    lastResult = res?.word
      ? {
          get text() {
            return S.result(signLabel(res.word), Math.round(res.confidence * 100));
          },
          confidence: res.confidence,
          res,
        }
      : { get text() { return S.notRecognized; }, confidence: 0, res };

    if (res?.word && res.word === target) {
      const isNew = !progress.isSignRecognized(target);
      progress.markSignRecognized(target);
      onProgress();
      const shownResult = lastResult;
      setStatus(() => shownResult.text);
      render();
      const cell = $('sign-album').querySelector(`[data-word="${target}"]`);
      if (isNew) {
        cell?.classList.add('new');
        mascot.celebrate(S.cheerNew(signLabel(target)), 2500);
        if (cell) burstAt(cell, 60);
      } else {
        mascot.celebrate(S.cheerSaw(signLabel(target)), 1500);
      }
    } else {
      const shownResult = lastResult;
      setStatus(() => `${shownResult.text}. ${S.again}`);
      render();
    }
  }

  // Кадр камеры на этой вкладке. Возвращает { text, confidence } для строки
  // результата модели или null, если показывать нечего.
  function onFrame(result, now, video) {
    if (recorder.state === 'idle') return lastResult;
    const r = recorder.push(frameFromResult(result, video.videoWidth, video.videoHeight), now);
    const countdown = $('sign-countdown');
    if (r.state === 'countdown') {
      countdown.hidden = false;
      countdown.textContent = String(r.secondsLeft);
      mascot.setBase('watch', S.ready);
      return { text: S.ready, confidence: 0 };
    }
    if (r.state === 'recording') {
      countdown.hidden = true;
      showRing(r.progress);
      mascot.setBase('watch', S.recording);
      return { text: S.recording, confidence: 0 };
    }
    if (r.state === 'done') finish(r);
    return lastResult;
  }

  return {
    // Вход на вкладку: загрузить модель (один раз) и отрисовать.
    enter() {
      load();
      render();
    },
    // Уход с вкладки или выключение камеры: остановить запись и анимацию.
    leave() {
      cancelRecording();
      hideDemo();
      render();
    },
    onStop() {
      cancelRecording();
      render();
    },
    onFrame,
    get recording() {
      return recorder.state !== 'idle';
    },
    // Для ?debug: три ближайших слова и порог.
    debugLines() {
      const res = lastResult?.res;
      if (!debug || !res || !model) return null;
      return {
        top: res.top.map((t) => S.debugDistance(signLabel(t.word), t.distance)),
        threshold: S.debugThreshold(model.params.maxDistance),
      };
    },
    render,
    // Смена языка: новые названия, порядок альбома и подписи кнопок.
    relabel() {
      const word = current();
      words = sortSigns(words);
      index = Math.max(0, words.indexOf(word));
      $('sign-album').replaceChildren();
      $('sign-slow').textContent = S.slow;
      $('sign-watch').textContent = player ? S.watchHide : S.watch;
      setStatus(status);
      render();
    },
    get total() {
      return model?.words.length ?? 0;
    },
  };
}
