// Классификатор статических букв в браузере: логистическая регрессия из
// эксперимента (experiments/model/export_model.py → public/models/letter-model.json).
// Без библиотек и без сети: модель — локальный файл, расчёт — несколько
// умножений на кадр. Модель обучена на датасете Bukva и не проверена
// носителями РЖЯ: на странице рядом с ответом всегда бейдж «Эксперимент».
//
// Интерфейс тот же, что у заглушки (recognizer-stub.js):
//   recognize(hand) → { letter, confidence } | null;  reset().

import { FINGERS, analyzeHand } from './handshape.js';

export const MODEL_URL = new URL('../public/models/letter-model.json', import.meta.url).href;
const FORMAT = 'tinysigns-letter-logreg/1';
const FEATURE_COUNT = 69;

// Признаки кадра — те же 69 чисел, что experiments/model/features.py:
// 63 — нормализованные точки worldLandmarks, 6 — сгибание пальцев и угол ладони.
export function handFeatures(result, i = 0) {
  const world = result?.worldLandmarks?.[i];
  const shape = analyzeHand(result, i);
  if (!world || world.length !== 21 || !shape) return null;

  const mirror = result.handedness?.[i]?.[0]?.categoryName === 'Left' ? -1 : 1;
  const p0 = world[0];
  const rel = world.map((p) => [(p.x - p0.x) * mirror, p.y - p0.y, p.z - p0.z]);
  const scale = Math.hypot(...rel[9]) || 1;

  const x = new Float64Array(FEATURE_COUNT);
  rel.forEach((p, k) => {
    x[k * 3] = p[0] / scale;
    x[k * 3 + 1] = p[1] / scale;
    x[k * 3 + 2] = p[2] / scale;
  });
  FINGERS.forEach((f, k) => (x[63 + k] = shape.fingers[f].flexion / 180));
  x[68] = shape.palm.angle / 180;
  return x;
}

// Вероятности букв (в порядке model.letters).
export function predictProba(model, x) {
  const { mean, scale } = model.scaler;
  const z = model.coef.map((row, c) => {
    let s = model.intercept[c];
    for (let j = 0; j < row.length; j++) s += row[j] * ((x[j] - mean[j]) / scale[j]);
    return s;
  });
  const max = Math.max(...z);
  const e = z.map((v) => Math.exp(v - max));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

export function validateModel(model) {
  const ok =
    model?.format === FORMAT &&
    Array.isArray(model.letters) &&
    model.coef?.length === model.letters.length &&
    model.intercept?.length === model.letters.length &&
    model.coef.every((row) => row.length === FEATURE_COUNT) &&
    model.scaler?.mean?.length === FEATURE_COUNT &&
    model.scaler?.scale?.length === FEATURE_COUNT;
  if (!ok) throw new Error('Файл модели повреждён или другого формата');
  return model;
}

export async function loadLetterModel(url = MODEL_URL) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Модель не загрузилась: ${res.status}`);
  return validateModel(await res.json());
}

// Тот же ответ MediaPipe, но с переставленными метками «левая / правая».
// Нужно для проверки в режиме отладки: если камера помечает руку зеркально,
// модель видит отражённую форму.
export function swapHandedness(hand) {
  const swap = { Left: 'Right', Right: 'Left' };
  return {
    ...hand,
    handedness: hand.handedness?.map((cats) =>
      cats.map((c) => ({ ...c, categoryName: swap[c.categoryName] ?? c.categoryName })),
    ),
  };
}

// Распознавание в реальном времени: вероятности усредняются за последние
// smoothingFrames кадров с рукой, чтобы ответ не мигал.
// Ответ: { letter, confidence, top, label } — top: три самые вероятные буквы
// [{ letter, p }], label — метка руки MediaPipe, по которой строились признаки.
export function createLetterRecognizer(model, { smoothingFrames = 8 } = {}) {
  let recent = [];
  let swapHands = false;
  return {
    isStub: false,
    letters: model.letters,
    // Режим отладки: переставлять метки «левая / правая» перед расчётом.
    set swapHands(value) {
      swapHands = Boolean(value);
      recent = [];
    },
    get swapHands() {
      return swapHands;
    },
    reset() {
      recent = [];
    },
    recognize(hand) {
      const input = hand && swapHands ? swapHandedness(hand) : hand;
      const x = input ? handFeatures(input) : null;
      if (!x) {
        recent = [];
        return null;
      }
      recent.push(predictProba(model, x));
      if (recent.length > smoothingFrames) recent.shift();
      const avg = model.letters.map((_, c) => recent.reduce((s, p) => s + p[c], 0) / recent.length);
      const order = avg.map((p, c) => [p, c]).sort((a, b) => b[0] - a[0]);
      const [best] = order;
      return {
        letter: model.letters[best[1]],
        confidence: best[0],
        top: order.slice(0, 3).map(([p, c]) => ({ letter: model.letters[c], p })),
        label: input.handedness?.[0]?.[0]?.categoryName ?? null,
      };
    },
  };
}
