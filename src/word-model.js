// Распознавание жестов слов сравнением с образцами (DTW, динамическое
// выравнивание по времени). Образцы — последовательности точек рук из видео
// samples/words (один человек, одобрено носителем РЖЯ), файл
// public/models/word-model.json собирает experiments/words/build_word_model.mjs.
// Модель — эксперимент: на странице рядом с ответом бейдж «Эксперимент».
//
// Один и тот же код работает в браузере и в Node (проверка в experiments/).
// Видео не нужно: только точки рук MediaPipe.
//
// Кадр — до двух рук в формате извлечения:
//   { hands: [{ image: [[x, y, z] × 21], world: [[x, y, z] × 21] }], width, height }
// image — экранные координаты (доли ширины и высоты кадра), world — метры.

import { FINGERS, fingerFlexion } from './handshape.js';

export const WORD_MODEL_URL = new URL('../public/models/word-model.json', import.meta.url).href;
const FORMAT = 'tinysigns-word-dtw/1';

// Признаки руки: есть ли рука, положение запястья относительно центра жеста
// (среднего положения запястий, в размерах ладони), направление ладони в кадре, сгибание пяти пальцев.
const SLOT = 10;
export const FRAME_SIZE = 2 * SLOT;
// Пропуск руки не длиннее стольких кадров заполняется её последним
// положением: MediaPipe теряет руку на отдельных кадрах, это не жест.
export const GAP_FRAMES = 4;
// Веса групп признаков в расстоянии между кадрами.
export const DEFAULT_WEIGHTS = { present: 1, position: 0.6, direction: 0.5, flexion: 1 };

const toPoints = (packed) => packed.map(([x, y, z]) => ({ x, y, z }));

// Сгибание пальцев (градусы / 180) — тот же расчёт, что у букв (handshape.js).
function flexions(world) {
  const points = toPoints(world);
  return FINGERS.map((f) => fingerFlexion(points, f) / 180);
}

const px = (p, width, height) => [p[0] * width, p[1] * height];

// Последовательность кадров → массив векторов признаков (Float64Array FRAME_SIZE).
// Пустые кадры в начале и конце отбрасываются. Руки раскладываются по двум
// местам (A, B) по положению: в первом кадре A — левее в кадре, дальше каждая
// рука остаётся в том месте, где была ближе всего. Метки MediaPipe
// «левая / правая» не используются: на живой камере они бывают зеркальными.
export function sequenceFeatures(frames, weights = DEFAULT_WEIGHTS) {
  let start = frames.findIndex((f) => f.hands?.length);
  if (start === -1) return [];
  let end = frames.length - 1;
  while (!frames[end].hands?.length) end -= 1;
  const clip = frames.slice(start, end + 1);

  // Размер ладони в пикселях (запястье → основание среднего пальца), медиана.
  const sizes = [];
  for (const f of clip) {
    for (const h of f.hands ?? []) {
      const [x0, y0] = px(h.image[0], f.width, f.height);
      const [x9, y9] = px(h.image[9], f.width, f.height);
      sizes.push(Math.hypot(x9 - x0, y9 - y0));
    }
  }
  sizes.sort((a, b) => a - b);
  const scale = sizes[Math.floor(sizes.length / 2)] || 1;

  let last = [null, null]; // последнее положение запястья в местах A и B
  const placed = [];
  for (const f of clip) {
    const hands = (f.hands ?? []).slice(0, 2).map((h) => ({ h, wrist: px(h.image[0], f.width, f.height) }));
    const slots = [null, null];
    if (hands.length === 2) {
      const d = (k, s) => (last[s] ? Math.hypot(hands[k].wrist[0] - last[s][0], hands[k].wrist[1] - last[s][1]) : 0);
      const keep = last[0] || last[1] ? d(0, 0) + d(1, 1) <= d(0, 1) + d(1, 0) : hands[0].wrist[0] <= hands[1].wrist[0];
      slots[0] = keep ? hands[0] : hands[1];
      slots[1] = keep ? hands[1] : hands[0];
    } else if (hands.length === 1) {
      const [one] = hands;
      const dist = (s) => (last[s] ? Math.hypot(one.wrist[0] - last[s][0], one.wrist[1] - last[s][1]) : Infinity);
      slots[last[1] && dist(1) < dist(0) ? 1 : 0] = one;
    }
    slots.forEach((s, k) => s && (last[k] = s.wrist));
    placed.push({ f, slots });
  }

  // Короткие пропуски руки — её последнее положение.
  for (let k = 0; k < 2; k++) {
    let prev = -1;
    placed.forEach((p, i) => {
      if (!p.slots[k]) return;
      if (prev >= 0 && i - prev - 1 <= GAP_FRAMES) {
        for (let g = prev + 1; g < i; g++) placed[g].slots[k] = placed[prev].slots[k];
      }
      prev = i;
    });
  }

  // Центр жеста — среднее положение запястий.
  let cx = 0;
  let cy = 0;
  let count = 0;
  for (const p of placed) {
    for (const s of p.slots) {
      if (!s) continue;
      cx += s.wrist[0];
      cy += s.wrist[1];
      count += 1;
    }
  }
  const origin = [cx / count, cy / count];

  const out = [];
  for (const { f, slots } of placed) {
    const x = new Float64Array(FRAME_SIZE);
    slots.forEach((s, k) => {
      if (!s) return;
      const o = k * SLOT;
      const [x9, y9] = px(s.h.image[9], f.width, f.height);
      const len = Math.hypot(x9 - s.wrist[0], y9 - s.wrist[1]) || 1;
      x[o] = weights.present;
      x[o + 1] = (weights.position * (s.wrist[0] - origin[0])) / scale;
      x[o + 2] = (weights.position * (s.wrist[1] - origin[1])) / scale;
      x[o + 3] = (weights.direction * (x9 - s.wrist[0])) / len;
      x[o + 4] = (weights.direction * (y9 - s.wrist[1])) / len;
      flexions(s.h.world).forEach((v, j) => (x[o + 5 + j] = weights.flexion * v));
    });
    out.push(x);
  }
  return out;
}

// Зеркальный жест (другая рука или зеркальная камера): x → −x, места A и B
// меняются. Сгибание пальцев от зеркала не меняется.
export function mirrorSequence(seq) {
  return seq.map((x) => {
    const m = new Float64Array(FRAME_SIZE);
    for (let k = 0; k < 2; k++) {
      const from = k * SLOT;
      const to = (1 - k) * SLOT;
      for (let j = 0; j < SLOT; j++) m[to + j] = x[from + j];
      m[to + 1] = -m[to + 1];
      m[to + 3] = -m[to + 3];
    }
    return m;
  });
}

function frameDistance(a, b) {
  let s = 0;
  for (let j = 0; j < FRAME_SIZE; j++) s += (a[j] - b[j]) ** 2;
  return Math.sqrt(s);
}

// DTW: средняя стоимость пути выравнивания между query и template.
// open: true — образец может совпасть с любым отрезком query (живая запись
// длиннее жеста: до и после него рука может просто быть в кадре).
export function dtwDistance(query, template, { open = false } = {}) {
  const n = query.length;
  const m = template.length;
  if (!n || !m) return Infinity;
  // cost[i][j] и длина пути len[i][j]; строки — кадры образца.
  let prevCost = new Float64Array(n + 1).fill(Infinity);
  let prevLen = new Float64Array(n + 1);
  if (open) prevCost.fill(0);
  else prevCost[0] = 0;
  for (let j = 1; j <= m; j++) {
    const cost = new Float64Array(n + 1).fill(Infinity);
    const len = new Float64Array(n + 1);
    for (let i = 1; i <= n; i++) {
      const d = frameDistance(query[i - 1], template[j - 1]);
      let best = prevCost[i - 1];
      let bestLen = prevLen[i - 1];
      if (prevCost[i] < best) [best, bestLen] = [prevCost[i], prevLen[i]];
      if (cost[i - 1] < best) [best, bestLen] = [cost[i - 1], len[i - 1]];
      cost[i] = best + d;
      len[i] = bestLen + 1;
    }
    prevCost = cost;
    prevLen = len;
  }
  if (!open) return prevCost[n] / prevLen[n];
  let best = Infinity;
  for (let i = 1; i <= n; i++) if (prevLen[i] && prevCost[i] / prevLen[i] < best) best = prevCost[i] / prevLen[i];
  return best;
}

// Расстояние до каждого слова: лучший из его образцов, обычный или зеркальный.
export function wordDistances(model, seq, { open = false } = {}) {
  const mirrored = mirrorSequence(seq);
  const dist = new Map(model.words.map((w) => [w, Infinity]));
  for (const t of model.templates) {
    const d = Math.min(dtwDistance(seq, t.frames, { open }), dtwDistance(mirrored, t.frames, { open }));
    if (d < dist.get(t.word)) dist.set(t.word, d);
  }
  return dist;
}

// Ответ: { word, confidence, distance, top } или null, если жест не похож
// ни на один образец (расстояние больше model.params.maxDistance).
// confidence — доля слова среди всех по exp(−расстояние / temperature).
export function classifySequence(model, seq, { open = false } = {}) {
  if (!seq.length) return null;
  const dist = wordDistances(model, seq, { open });
  const { temperature, maxDistance } = model.params;
  const order = [...dist].sort((a, b) => a[1] - b[1]);
  const weights = order.map(([, d]) => Math.exp(-(d - order[0][1]) / temperature));
  const sum = weights.reduce((a, b) => a + b, 0);
  const top = order.slice(0, 3).map(([word, d], k) => ({ word, distance: d, p: weights[k] / sum }));
  const [best] = top;
  if (!(best.distance <= maxDistance)) return { word: null, confidence: 0, distance: best.distance, top };
  return { word: best.word, confidence: best.p, distance: best.distance, top };
}

export function validateWordModel(model) {
  const ok =
    model?.format === FORMAT &&
    Array.isArray(model.words) &&
    Array.isArray(model.templates) &&
    model.templates.every((t) => model.words.includes(t.word) && t.frames.every((x) => x.length === FRAME_SIZE)) &&
    model.params?.temperature > 0 &&
    model.params?.maxDistance > 0;
  if (!ok) throw new Error('Файл модели слов повреждён или другого формата');
  return {
    ...model,
    templates: model.templates.map((t) => ({ ...t, frames: t.frames.map((x) => Float64Array.from(x)) })),
  };
}

export async function loadWordModel(url = WORD_MODEL_URL) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Модель слов не загрузилась: ${res.status}`);
  return validateWordModel(await res.json());
}

// Ответ MediaPipe (живая камера) → кадр в формате извлечения.
export function frameFromResult(result, width, height) {
  const pack = (points) => points.map((p) => [p.x, p.y, p.z]);
  return {
    width,
    height,
    hands: (result?.landmarks ?? []).slice(0, 2).map((points, k) => ({
      image: pack(points),
      world: pack(result.worldLandmarks[k]),
    })),
  };
}
