// Распознавание руки через MediaPipe Hand Landmarker.
// Всё работает локально: код, WASM и модель загружаются из public/vendor/.

import {
  FilesetResolver,
  HandLandmarker,
} from '../public/vendor/mediapipe/vision_bundle.mjs';

const VENDOR = new URL('../public/vendor/mediapipe/', import.meta.url);
const WASM_PATH = new URL('wasm', VENDOR).href;
const MODEL_PATH = new URL('models/hand_landmarker.task', VENDOR).href;

export const HAND_CONNECTIONS = HandLandmarker.HAND_CONNECTIONS;

export async function createHandTracker() {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
  });

  try {
    return await HandLandmarker.createFromOptions(fileset, options('GPU'));
  } catch (err) {
    console.warn('GPU недоступен, используем CPU', err);
    return HandLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

// Рисует точки и связи руки. Координаты landmarks нормированы (0..1).
export function drawHand(ctx, landmarks) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  if (!landmarks) return;

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#4fc3f7';
  ctx.beginPath();
  for (const { start, end } of HAND_CONNECTIONS) {
    ctx.moveTo(landmarks[start].x * width, landmarks[start].y * height);
    ctx.lineTo(landmarks[end].x * width, landmarks[end].y * height);
  }
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  for (const p of landmarks) {
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
