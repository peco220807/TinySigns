// Страница урока: проверка формы руки по эталонам (lesson.html).

import { createCameraSession, setStatus } from './camera-session.js';
import { drawHand } from './hands.js';
import { analyzeHand } from './handshape.js';
import { initDebugPanel, isDebugMode } from './debug.js';
import { checkShape, resultKey } from './check.js';
import { feedbackText } from './feedback.js';
import { SHAPES, lessonShapes } from './shapes.js';
import { createStabilizer } from './stable.js';
import { initLessonUI } from './lesson-ui.js';
import { initPwa } from './pwa.js';

const handStatusEl = document.getElementById('hand-status');
const updateDebug = initDebugPanel(document.getElementById('debug'));

let lastFeedbackKey = null;
let reference = null; // выбранный эталон или null — тогда только «рука в кадре / не видна»
const stabilizer = createStabilizer();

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

// Урок: в режиме отладки — все эталоны, включая тестовые; иначе — только
// проверенные носителем РЖЯ.
const debug = isDebugMode();
const lessonUI = initLessonUI({
  shapes: debug ? SHAPES : lessonShapes(),
  debug,
  letterParam: new URLSearchParams(location.search).get('letter'),
  onReferenceChange(shape) {
    reference = shape;
    stabilizer.reset();
    showFeedback(null);
  },
});

createCameraSession({
  video: document.getElementById('camera'),
  overlay: document.getElementById('overlay'),
  startBtn: document.getElementById('start'),
  stopBtn: document.getElementById('stop'),
  statusEl: document.getElementById('status'),
  onFrame(result, ctx, now) {
    const shape = analyzeHand(result);
    const raw = reference
      ? checkShape(shape, reference)
      : { code: shape ? 'HAND_VISIBLE' : 'HAND_NOT_VISIBLE' };
    const shown = stabilizer.push(resultKey(raw), raw, now);

    drawHand(ctx, result.landmarks[0], shown);
    showFeedback(shown);
    lessonUI.handleResult(shown, now);
    updateDebug?.(shape);
  },
  onStop() {
    stabilizer.reset();
    showFeedback(null);
    lessonUI.resetHold();
  },
});

// Урок тоже работает без интернета: тот же service worker.
initPwa();
