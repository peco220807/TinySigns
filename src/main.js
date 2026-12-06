import { startCamera, stopCamera } from './camera.js';
import { createHandTracker, drawHand } from './hands.js';
import { analyzeHand } from './handshape.js';
import { initDebugPanel, isDebugMode } from './debug.js';
import { checkShape, resultKey } from './check.js';
import { feedbackText } from './feedback.js';
import { SHAPES, lessonShapes } from './shapes.js';
import { createStabilizer } from './stable.js';

const video = document.getElementById('camera');
const overlay = document.getElementById('overlay');
const ctx = overlay.getContext('2d');
const startBtn = document.getElementById('start');
const stopBtn = document.getElementById('stop');
const statusEl = document.getElementById('status');
const handStatusEl = document.getElementById('hand-status');
const shapeSelect = document.getElementById('shape-select');
const shapeNoteEl = document.getElementById('shape-note');
const updateDebug = initDebugPanel(document.getElementById('debug'));

const CAMERA_MESSAGES = {
  INSECURE_CONTEXT: 'Камера доступна только на localhost или по HTTPS.',
  NOT_SUPPORTED: 'Этот браузер не поддерживает доступ к камере.',
  PERMISSION_DENIED: 'Нет доступа к камере. Разрешите его в настройках браузера.',
  NO_CAMERA: 'Камера не найдена.',
  CAMERA_BUSY: 'Камера занята другим приложением.',
  UNKNOWN: 'Не удалось включить камеру.',
};

let trackerPromise = null;
let running = false;
let loopId = 0; // номер текущего цикла: старые циклы сами завершаются
let lastVideoTime = -1;
let lastFeedbackKey = null;
let reference = null; // выбранный эталон или null — тогда только «рука в кадре / не видна»
const stabilizer = createStabilizer();

function setStatus(el, text, isError = false) {
  el.textContent = text;
  el.classList.toggle('error', isError);
}

// Подсказка текстом. result === null — подсказки нет.
function showFeedback(result) {
  const key = result ? resultKey(result) : null;
  if (key === lastFeedbackKey) return; // не трогаем DOM на каждом кадре
  lastFeedbackKey = key;
  setStatus(handStatusEl, result ? feedbackText(result) : '');
  handStatusEl.classList.toggle('ok', result?.code === 'OK');
  handStatusEl.classList.toggle(
    'hint',
    Boolean(result) && !['OK', 'HAND_VISIBLE'].includes(result.code),
  );
}

function clearHand() {
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  stabilizer.reset();
  showFeedback(null);
}

// Эталоны в списке: в режиме отладки — все, включая тестовые; иначе — только
// проверенные носителем РЖЯ.
function initShapeSelect() {
  const debug = isDebugMode();
  const shapes = debug ? SHAPES : lessonShapes();

  if (shapes.length === 0) {
    shapeNoteEl.textContent =
      'Эталоны букв ещё не добавлены: их проверяют носители РЖЯ. ' +
      'Пока приложение показывает только, видна ли рука в кадре.';
    return;
  }

  for (const shape of shapes) {
    const option = document.createElement('option');
    option.value = shape.id;
    option.textContent = shape.verified ? shape.title : `${shape.title} (не проверено)`;
    shapeSelect.append(option);
  }
  shapeSelect.closest('label').hidden = false;
  if (debug) {
    shapeNoteEl.textContent =
      'Режим отладки: тестовые формы не являются буквами РЖЯ и нужны только для проверки механизма.';
  }

  shapeSelect.addEventListener('change', () => {
    reference = shapes.find((s) => s.id === shapeSelect.value) ?? null;
    stabilizer.reset();
    showFeedback(null);
  });
}

initShapeSelect();

function loop(tracker, id) {
  if (!running || id !== loopId) return;
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
    }

    let result;
    try {
      result = tracker.landmarker.detectForVideo(video, performance.now());
    } catch (err) {
      console.error(err);
      running = false;
      handleDetectError(tracker);
      return;
    }

    const shape = analyzeHand(result);
    const raw = reference
      ? checkShape(shape, reference)
      : { code: shape ? 'HAND_VISIBLE' : 'HAND_NOT_VISIBLE' };
    const shown = stabilizer.push(resultKey(raw), raw, performance.now());

    drawHand(ctx, result.landmarks[0], shown);
    showFeedback(shown);
    updateDebug?.(shape);
  }
  requestAnimationFrame(() => loop(tracker, id));
}

// Ошибка на GPU: один раз пересоздаём модель на CPU. Иначе сообщаем текстом.
async function handleDetectError(tracker) {
  clearHand();
  tracker.landmarker.close();
  trackerPromise = null;

  if (tracker.delegate !== 'GPU') {
    setStatus(statusEl, 'Не удалось распознать руку. Обновите страницу.', true);
    return;
  }

  setStatus(statusEl, 'Камера включена. Переключаем распознавание на процессор…');
  trackerPromise = createHandTracker({ forceCpu: true });
  await runTracker();
}

// Ждёт модель и запускает цикл распознавания.
async function runTracker() {
  let tracker;
  try {
    tracker = await trackerPromise;
  } catch (err) {
    console.error(err);
    trackerPromise = null; // можно попробовать снова
    setStatus(statusEl, 'Камера включена, но модель руки не загрузилась.', true);
    return;
  }

  if (!video.srcObject) return; // камеру выключили, пока грузилась модель
  setStatus(statusEl, 'Камера включена.');
  running = true;
  lastVideoTime = -1;
  loopId += 1;
  loop(tracker, loopId);
}

function stopAll() {
  running = false;
  stopCamera(video);
  clearHand();
}

startBtn.addEventListener('click', async () => {
  startBtn.disabled = true;
  setStatus(statusEl, 'Запрашиваем доступ к камере…');
  try {
    await startCamera(video);
  } catch (err) {
    console.error(err);
    startBtn.disabled = false;
    setStatus(statusEl, CAMERA_MESSAGES[err.code] ?? CAMERA_MESSAGES.UNKNOWN, true);
    return;
  }
  stopBtn.disabled = false;

  setStatus(statusEl, 'Камера включена. Загружаем модель руки…');
  trackerPromise ??= createHandTracker();
  await runTracker();
});

stopBtn.addEventListener('click', () => {
  stopAll();
  stopBtn.disabled = true;
  startBtn.disabled = false;
  setStatus(statusEl, 'Камера выключена.');
});

// Освобождаем камеру при уходе со страницы.
window.addEventListener('pagehide', stopAll);
