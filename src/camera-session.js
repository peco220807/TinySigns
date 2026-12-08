// Камера и цикл распознавания руки — общий код для главной страницы и урока.
// Кадры остаются в браузере: ничего не записывается и не отправляется.
//
// createCameraSession({ video, overlay, startBtn, stopBtn, statusEl, onFrame, onStop })
//   onFrame(result, ctx, now) — на каждый новый кадр: result — ответ
//     MediaPipe Hand Landmarker (landmarks, worldLandmarks, handedness),
//     ctx — 2D-контекст разметки поверх видео, now — performance.now();
//   onStop() — камера выключена или распознавание остановлено: очистить вывод.
// Возвращает { stop, setNumHands(n), refreshStatus() }: setNumHands — сколько
// рук искать (1 — буквы, 2 — жесты слов), меняется без перезапуска камеры;
// refreshStatus — заново вывести текущее сообщение (после смены языка).

import { startCamera, stopCamera } from './camera.js';
import { createHandTracker } from './hands.js';
import { CAMERA_TEXTS } from './texts.js';

// Тексты — в texts.js (CAMERA_TEXTS): меняются вместе с языком страницы.
export { CAMERA_TEXTS as CAMERA_MESSAGES };

export function setStatus(el, text, isError = false) {
  el.textContent = text;
  el.classList.toggle('error', isError);
}

export function createCameraSession({ video, overlay, startBtn, stopBtn, statusEl, onFrame, onStop }) {
  const ctx = overlay.getContext('2d');
  let trackerPromise = null;
  let running = false;
  let loopId = 0; // номер текущего цикла: старые циклы сами завершаются
  let lastVideoTime = -1;
  let numHands = 1;
  let lastStatus = ['off', false];

  function say(key, isError = false) {
    lastStatus = [key, isError];
    setStatus(statusEl, CAMERA_TEXTS[key] ?? CAMERA_TEXTS.UNKNOWN, isError);
  }

  function clear() {
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    onStop?.();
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
      onFrame(result, ctx, performance.now());
    }
    requestAnimationFrame(() => loop(tracker, id));
  }

  // Ошибка на GPU: один раз пересоздаём модель на CPU. Иначе сообщаем текстом.
  async function handleDetectError(tracker) {
    clear();
    tracker.landmarker.close();
    trackerPromise = null;

    if (tracker.delegate !== 'GPU') {
      say('detectFailed', true);
      return;
    }

    say('switchingToCpu');
    trackerPromise = createHandTracker({ forceCpu: true, numHands });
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
      say('modelFailed', true);
      return;
    }

    if (!video.srcObject) return; // камеру выключили, пока грузилась модель
    say('on');
    running = true;
    lastVideoTime = -1;
    loopId += 1;
    loop(tracker, loopId);
  }

  function stopAll() {
    running = false;
    stopCamera(video);
    clear();
  }

  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    say('requesting');
    try {
      await startCamera(video);
    } catch (err) {
      console.error(err);
      startBtn.disabled = false;
      say(err.code in CAMERA_TEXTS ? err.code : 'UNKNOWN', true);
      return;
    }
    stopBtn.disabled = false;

    say('loadingModel');
    trackerPromise ??= createHandTracker({ numHands });
    await runTracker();
  });

  stopBtn.addEventListener('click', () => {
    stopAll();
    stopBtn.disabled = true;
    startBtn.disabled = false;
    say('off');
  });

  // Освобождаем камеру при уходе со страницы.
  window.addEventListener('pagehide', stopAll);

  async function setNumHands(n) {
    if (n === numHands) return;
    numHands = n;
    if (!trackerPromise) return; // модель ещё не создана: возьмёт numHands при создании
    try {
      const tracker = await trackerPromise;
      await tracker.landmarker.setOptions({ numHands });
    } catch (err) {
      console.error(err);
    }
  }

  return { stop: stopAll, setNumHands, refreshStatus: () => say(...lastStatus) };
}
