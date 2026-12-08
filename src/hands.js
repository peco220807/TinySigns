// Распознавание руки через MediaPipe Hand Landmarker.
// Всё работает локально: код, WASM и модель загружаются из public/vendor/.

import {
  FilesetResolver,
  HandLandmarker,
} from '../public/vendor/mediapipe/vision_bundle.js';

const VENDOR = new URL('../public/vendor/mediapipe/', import.meta.url);
const WASM_PATH = new URL('wasm', VENDOR).href;
const MODEL_PATH = new URL('models/hand_landmarker.task', VENDOR).href;

export const HAND_CONNECTIONS = HandLandmarker.HAND_CONNECTIONS;

let filesetPromise = null;

// Возвращает { landmarker, delegate }. Сначала пробует GPU, при ошибке — CPU.
// forceCpu: true — сразу CPU (например, если GPU сломался во время работы).
// numHands — сколько рук искать: 1 для букв, 2 для жестов слов.
export async function createHandTracker({ forceCpu = false, numHands = 1 } = {}) {
  filesetPromise ??= FilesetResolver.forVisionTasks(WASM_PATH);
  const fileset = await filesetPromise;
  const create = (delegate) =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_PATH, delegate },
      runningMode: 'VIDEO',
      numHands,
    }).then((landmarker) => ({ landmarker, delegate }));

  if (!forceCpu) {
    try {
      return await create('GPU');
    } catch (err) {
      console.warn('GPU недоступен, используем CPU', err);
    }
  }
  return create('CPU');
}

// Точки пальцев и ладони — для выделения места ошибки на разметке.
const FINGER_POINTS = {
  thumb: [1, 2, 3, 4],
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};
const PALM_POINTS = [0, 1, 5, 9, 13, 17];

const COLORS = { base: '#4fc3f7', ok: '#43a047', hint: '#ff6d00', point: '#ffffff' };

// Какие точки выделить для результата проверки.
export function highlightPoints(result) {
  if (result?.finger) return new Set(FINGER_POINTS[result.finger]);
  if (result?.code === 'PALM_TURNED') return new Set(PALM_POINTS);
  return new Set();
}

function strokeEdges(ctx, landmarks, edges, color, width) {
  const { width: w, height: h } = ctx.canvas;
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const { start, end } of edges) {
    ctx.moveTo(landmarks[start].x * w, landmarks[start].y * h);
    ctx.lineTo(landmarks[end].x * w, landmarks[end].y * h);
  }
  ctx.stroke();
}

// Рисует точки и связи руки. Координаты landmarks нормированы (0..1).
// result — результат проверки: при OK рука зелёная, место ошибки выделяется
// оранжевым и толще остальных линий (различимо не только по цвету).
// Несколько рук (жесты слов): все одним цветом, без подсветки.
export function drawHands(ctx, hands) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  for (const landmarks of hands ?? []) {
    strokeEdges(ctx, landmarks, HAND_CONNECTIONS, COLORS.base, 3);
    ctx.fillStyle = COLORS.point;
    for (const p of landmarks) {
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawHand(ctx, landmarks, result = null) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  if (!landmarks) return;

  const marked = highlightPoints(result);
  const isMarked = ({ start, end }) => marked.has(start) && marked.has(end);
  const baseColor = result?.code === 'OK' ? COLORS.ok : COLORS.base;

  strokeEdges(ctx, landmarks, HAND_CONNECTIONS.filter((e) => !isMarked(e)), baseColor, 3);
  strokeEdges(ctx, landmarks, HAND_CONNECTIONS.filter(isMarked), COLORS.hint, 8);

  landmarks.forEach((p, i) => {
    const hot = marked.has(i);
    ctx.fillStyle = hot ? COLORS.hint : COLORS.point;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, hot ? 7 : 4, 0, Math.PI * 2);
    ctx.fill();
  });
}
