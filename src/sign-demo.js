// Анимация жеста слова точками и линиями — «Посмотреть жест». Без видео и
// без лица: только 21 точка каждой руки по кадрам из одного дубля записи
// samples/words (одобрено носителем РЖЯ). Файл public/models/word-demo.json
// собирает experiments/words/build_word_model.mjs.
//
// Формат: { format, fps, words: { слово: { aspect, frames: [[рука: [x, y] × 21]] } } },
// x, y — целые 0…1000 (доли ширины и высоты кадра).

export const WORD_DEMO_URL = new URL('../public/models/word-demo.json', import.meta.url).href;
const FORMAT = 'tinysigns-word-demo/1';
const GAP_FRAMES = 4; // как в word-model.js: короткая потеря руки — не жест
const NEAR = 0.08; // рука «та же», если запястье ближе этой доли кадра

const q = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000);

// Кадры извлечения → кадры анимации: пустые кадры по краям убираются,
// рука, потерянная на ≤ GAP_FRAMES кадров, остаётся на последнем месте.
export function demoFrames(frames) {
  const hands = frames.map((f) => (f.hands ?? []).map((h) => h.image.map(([x, y]) => [x, y])));
  const first = hands.findIndex((h) => h.length);
  if (first === -1) return [];
  let last = hands.length - 1;
  while (!hands[last].length) last -= 1;
  const clip = hands.slice(first, last + 1);

  const near = (a, b) => Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) < NEAR;
  for (let i = 1; i < clip.length; i++) {
    const prev = clip[i - 1];
    const ahead = clip.slice(i + 1, i + 1 + GAP_FRAMES);
    // Кадр без рук посреди жеста: руки вернутся скоро — держим прежние.
    if (!clip[i].length) {
      if (ahead.some((f) => f.length)) clip[i] = prev;
      continue;
    }
    // Пропала одна из двух рук: дорисовываем, если она скоро вернётся рядом.
    for (const hand of prev) {
      if (clip[i].length >= 2 || clip[i].some((h) => near(h, hand))) continue;
      if (ahead.some((f) => f.some((h) => near(h, hand)))) clip[i] = [...clip[i], hand];
    }
  }
  return clip.map((f) => f.map((h) => h.map(([x, y]) => [q(x), q(y)])));
}

export function validateWordDemo(demo) {
  const ok =
    demo?.format === FORMAT &&
    demo.fps > 0 &&
    Object.values(demo.words ?? {}).every(
      (w) => w.aspect > 0 && w.frames.every((f) => f.every((h) => h.length === 21)),
    );
  if (!ok) throw new Error('Файл анимации жестов повреждён или другого формата');
  return demo;
}

export async function loadWordDemo(url = WORD_DEMO_URL) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Анимация жестов не загрузилась: ${res.status}`);
  return validateWordDemo(await res.json());
}

// Соединения точек руки (как у MediaPipe): ладонь и пять пальцев.
const EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

// Область движения рук в единицах высоты кадра (x умножен на aspect),
// с полями PAD от размера области.
const PAD = 0.2;
export function demoBox(entry) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const f of entry.frames) {
    for (const h of f) {
      for (const [x, y] of h) {
        x0 = Math.min(x0, (x / 1000) * entry.aspect);
        x1 = Math.max(x1, (x / 1000) * entry.aspect);
        y0 = Math.min(y0, y / 1000);
        y1 = Math.max(y1, y / 1000);
      }
    }
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: entry.aspect, h: 1 };
  const pad = PAD * Math.max(x1 - x0, y1 - y0);
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

// Проигрыватель на canvas: повторяет жест по кругу, пока не вызван stop().
// Рисует так же зеркально, как камера на странице (CSS у canvas).
export function playSignDemo(canvas, entry, fps, { color = '#7c5cff', loopPauseMs = 600 } = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  // Вписываем в canvas область, где двигались руки (с полями), сохраняя
  // пропорции кадра записи: так руки крупнее, чем во всём кадре.
  const box = demoBox(entry);
  const scale = Math.min(W / box.w, H / box.h);
  const ox = (W - box.w * scale) / 2 - box.x * scale;
  const oy = (H - box.h * scale) / 2 - box.y * scale;
  const at = ([x, y]) => [ox + (x / 1000) * entry.aspect * scale, oy + (y / 1000) * scale];

  let raf = 0;
  let start = performance.now();
  const total = (entry.frames.length / fps) * 1000 + loopPauseMs;

  function draw(now) {
    const t = (now - start) % total;
    const i = Math.min(entry.frames.length - 1, Math.floor((t / 1000) * fps));
    ctx.clearRect(0, 0, W, H);
    for (const hand of entry.frames[i]) {
      const pts = hand.map(at);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, W / 120);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [a, b] of EDGES) {
        ctx.moveTo(...pts[a]);
        ctx.lineTo(...pts[b]);
      }
      ctx.stroke();
      ctx.fillStyle = '#ff5d8f';
      for (const [x, y] of pts) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2.5, W / 110), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
  return {
    stop() {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, W, H);
    },
    restart() {
      start = performance.now();
    },
  };
}
