// Извлечение точек руки из видео тем же MediaPipe Hand Landmarker, что и
// в приложении (public/vendor/mediapipe, tasks-vision 1.3.0, та же модель).
// Режим IMAGE: каждый кадр обрабатывается независимо, без слежения между кадрами.

import {
  FaceDetector,
  FilesetResolver,
  HandLandmarker,
} from '../../public/vendor/mediapipe/vision_bundle.js';

const VENDOR = new URL('../../public/vendor/mediapipe/', import.meta.url);

const fileset = await FilesetResolver.forVisionTasks(new URL('wasm', VENDOR).href);
const landmarker = await HandLandmarker.createFromOptions(fileset, {
  baseOptions: {
    modelAssetPath: new URL('models/hand_landmarker.task', VENDOR).href,
    delegate: 'CPU', // CPU — для воспроизводимости между запусками
  },
  runningMode: 'IMAGE',
  numHands: 1, // как в приложении
});

// Положение головы для анимации жестов слов («Тони показывает жест»):
// только рамка лица и 6 опорных точек, без изображения. Модель
// experiments/extract/models/blaze_face_short_range.tflite — только здесь,
// в приложение она не попадает.
let faces = null;
async function faceDetector() {
  faces ??= await FaceDetector.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: new URL('./models/blaze_face_short_range.tflite', import.meta.url).href,
      delegate: 'CPU',
    },
    runningMode: 'IMAGE',
  });
  return faces;
}

function detectFace(detector, video) {
  const d = detector.detect(video).detections?.[0];
  if (!d) return null;
  const W = video.videoWidth;
  const H = video.videoHeight;
  const b = d.boundingBox;
  return {
    box: [round(b.originX / W), round(b.originY / H), round(b.width / W), round(b.height / H)],
    points: (d.keypoints ?? []).map((p) => [round(p.x), round(p.y)]),
    score: round(d.categories?.[0]?.score ?? 0),
  };
}

// Для жестов слов — обе руки. Создаётся при первом запросе.
let twoHands = null;
async function twoHandLandmarker() {
  twoHands ??= await HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: new URL('models/hand_landmarker.task', VENDOR).href,
      delegate: 'CPU',
    },
    runningMode: 'IMAGE',
    numHands: 2,
  });
  return twoHands;
}

const round = (v) => Math.round(v * 1e5) / 1e5;
const pack = (points) => points.map((p) => [round(p.x), round(p.y), round(p.z)]);

// Запасной способ для видео, где рука мелкая: перекрывающиеся квадратные
// фрагменты кадра (доля короткой стороны), увеличенные до CROP_PX.
// Берём фрагмент с наибольшей уверенностью определения руки; перебор
// останавливается, как только уверенность ≥ CROP_GOOD_SCORE.
const CROP_SCALES = [0.5, 0.7];
const CROP_PX = 512;
const CROP_GOOD_SCORE = 0.9;
// Если во фрагментах первых CROP_GIVE_UP кадров руки нет, видео пропускаем.
const CROP_GIVE_UP = 3;
const work = document.createElement('canvas');
const crop = document.createElement('canvas');
crop.width = crop.height = CROP_PX;

function detectInCrops(video) {
  const W = video.videoWidth;
  const H = video.videoHeight;
  work.width = W;
  work.height = H;
  work.getContext('2d').drawImage(video, 0, 0);
  let best = null;
  for (const scale of CROP_SCALES) {
    const side = Math.min(W, H) * scale;
    const step = side / 2;
    for (let y0 = 0; y0 + side <= H + 1; y0 += step) {
      for (let x0 = 0; x0 + side <= W + 1; x0 += step) {
        crop.getContext('2d').drawImage(work, x0, y0, side, side, 0, 0, CROP_PX, CROP_PX);
        const r = landmarker.detect(crop);
        if (r.landmarks.length && (!best || r.handedness[0][0].score > best.score)) {
          best = { r, score: r.handedness[0][0].score, x0, y0, side };
        }
        if (best?.score >= CROP_GOOD_SCORE) break;
      }
      if (best?.score >= CROP_GOOD_SCORE) break;
    }
    if (best?.score >= CROP_GOOD_SCORE) break;
  }
  if (!best) return null;
  // Экранные координаты переводим из фрагмента обратно в координаты кадра.
  const image = best.r.landmarks[0].map((p) => ({
    x: (best.x0 + p.x * best.side) / W,
    y: (best.y0 + p.y * best.side) / H,
    z: p.z,
  }));
  return {
    label: best.r.handedness[0][0].categoryName,
    score: round(best.score),
    world: pack(best.r.worldLandmarks[0]),
    image: pack(image),
    crop: [round(best.x0 / W), round(best.y0 / H), round(best.side / Math.min(W, H))],
  };
}

// Если событие не пришло за это время (видео «зависло»), видео пропускается
// с ошибкой, а не останавливает весь проход.
const EVENT_TIMEOUT_MS = 20000;

function once(target, event) {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error(`timeout: ${event}`)), EVENT_TIMEOUT_MS);
    target.addEventListener(event, resolve, { once: true });
    target.addEventListener('error', () => reject(new Error(`video error: ${target.error?.message}`)), {
      once: true,
    });
  });
}

// url — адрес видео; кадры берутся равномерно на отрезке [from, to] длительности.
// crops: true — если во всём кадре руки нет, искать во фрагментах.
// fps — вместо frames: столько кадров в секунду (для жестов слов).
// hands: 2 — обе руки; в кадре вместо hand — массив hands.
// face: true — ещё и положение головы (detectFace) в каждом кадре.
window.extractVideo = async (url, { frames = 8, from = 0.15, to = 0.85, crops = false, fps = 0, hands = 1, face = false } = {}) => {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  await once(video, 'loadeddata');

  const duration = video.duration;
  if (fps) frames = Math.max(1, Math.round(duration * (to - from) * fps));
  const detector = hands === 2 ? await twoHandLandmarker() : landmarker;
  const faceDet = face ? await faceDetector() : null;
  const out = [];
  for (let i = 0; i < frames; i++) {
    const t = duration * (from + ((to - from) * (i + 0.5)) / frames);
    video.currentTime = t;
    await once(video, 'seeked');
    const r = detector.detect(video);
    if (hands === 2) {
      out.push({
        t: round(t),
        hands: r.landmarks.map((points, k) => ({
          label: r.handedness[k][0].categoryName,
          score: round(r.handedness[k][0].score),
          world: pack(r.worldLandmarks[k]),
          image: pack(points),
        })),
        ...(faceDet ? { face: detectFace(faceDet, video) } : {}),
      });
      continue;
    }
    let hand = r.landmarks.length
      ? {
          label: r.handedness[0][0].categoryName,
          score: round(r.handedness[0][0].score),
          world: pack(r.worldLandmarks[0]),
          image: pack(r.landmarks[0]),
        }
      : null;
    if (!hand && crops) hand = detectInCrops(video);
    out.push({ t: round(t), hand });
    if (crops && i + 1 === CROP_GIVE_UP && out.every((f) => !f.hand)) break;
  }
  const result = { duration: round(duration), width: video.videoWidth, height: video.videoHeight, frames: out };
  video.removeAttribute('src');
  video.load();
  return result;
};

document.getElementById('status').textContent = 'ready';
window.extractorReady = true;
