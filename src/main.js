import { startCamera, stopCamera } from './camera.js';
import { createHandTracker, drawHand } from './hands.js';
import { analyzeHand } from './handshape.js';
import { initDebugPanel } from './debug.js';

const video = document.getElementById('camera');
const overlay = document.getElementById('overlay');
const ctx = overlay.getContext('2d');
const startBtn = document.getElementById('start');
const stopBtn = document.getElementById('stop');
const statusEl = document.getElementById('status');
const handStatusEl = document.getElementById('hand-status');
const updateDebug = initDebugPanel(document.getElementById('debug'));

const CAMERA_MESSAGES = {
  INSECURE_CONTEXT: 'Камера доступна только на localhost или по HTTPS.',
  NOT_SUPPORTED: 'Этот браузер не поддерживает доступ к камере.',
  PERMISSION_DENIED: 'Нет доступа к камере. Разрешите его в настройках браузера.',
  NO_CAMERA: 'Камера не найдена.',
  CAMERA_BUSY: 'Камера занята другим приложением.',
  UNKNOWN: 'Не удалось включить камеру.',
};

// Сообщения о руке в кадре. Это не оценка жеста, только наличие руки.
const HAND_MESSAGES = {
  HAND_VISIBLE: 'Рука в кадре.',
  HAND_NOT_VISIBLE: 'Рука не видна. Поднимите руку так, чтобы вся кисть была в кадре.',
};

let trackerPromise = null;
let running = false;
let loopId = 0; // номер текущего цикла: старые циклы сами завершаются
let lastVideoTime = -1;
let lastHandCode = null;

function setStatus(el, text, isError = false) {
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function setHandCode(code) {
  if (code === lastHandCode) return; // не трогаем DOM на каждом кадре
  lastHandCode = code;
  setStatus(handStatusEl, code ? HAND_MESSAGES[code] : '');
}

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

    const landmarks = result.landmarks[0];
    drawHand(ctx, landmarks);
    setHandCode(landmarks ? 'HAND_VISIBLE' : 'HAND_NOT_VISIBLE');
    updateDebug?.(analyzeHand(result));
  }
  requestAnimationFrame(() => loop(tracker, id));
}

// Ошибка на GPU: один раз пересоздаём модель на CPU. Иначе сообщаем текстом.
async function handleDetectError(tracker) {
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  setHandCode(null);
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
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  setHandCode(null);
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
