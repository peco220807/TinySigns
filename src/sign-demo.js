// «Посмотреть жест»: кот Тони показывает жест слова. Лапки Тони двигаются по
// точкам рук из одного дубля записи samples/words (одобрено носителем РЖЯ) и
// стоят там же относительно головы, что и руки человека на записи: для жеста
// слова важно, где рука — у подбородка, перед грудью. Видео и лица в файле нет:
// только 21 точка каждой руки по кадрам и средняя рамка головы.
// Файл public/models/word-demo.json собирает experiments/words/build_word_model.mjs.
//
// Формат 2: { format, fps, words: { слово: { aspect, head, frames } } }
//   head   — [x, y, w, h] рамки лица, целые 0…1000 (доли кадра) или null;
//   frames — [{ hands: [[x, y, z] × 21] }]: x, y — целые 0…1000 (доли кадра),
//            z — глубина MediaPipe × 1000 (меньше — ближе к камере).

export const WORD_DEMO_URL = new URL('../public/models/word-demo.json', import.meta.url).href;
const FORMAT = 'tinysigns-word-demo/2';
const GAP_FRAMES = 4; // как в word-model.js: короткая потеря руки — не жест
const NEAR = 0.08; // рука «та же», если запястье ближе этой доли кадра
const SMOOTH = 1; // сглаживание: среднее по ±SMOOTH соседним кадрам

const q = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000);
const near = (a, b) => Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) < NEAR;

// Кадры извлечения → кадры анимации: пустые кадры по краям убираются,
// рука, потерянная на ≤ GAP_FRAMES кадров, остаётся на последнем месте,
// дрожание точек сглаживается по соседним кадрам.
export function demoFrames(frames) {
  const hands = frames.map((f) => (f.hands ?? []).map((h) => h.image.map(([x, y, z = 0]) => [x, y, z])));
  const first = hands.findIndex((h) => h.length);
  if (first === -1) return [];
  let last = hands.length - 1;
  while (!hands[last].length) last -= 1;
  const clip = hands.slice(first, last + 1);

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

  // Сглаживание: точка — среднее той же руки в соседних кадрах.
  const smooth = clip.map((f, i) =>
    f.map((hand) => {
      const same = [hand];
      for (let k = Math.max(0, i - SMOOTH); k <= Math.min(clip.length - 1, i + SMOOTH); k++) {
        if (k === i) continue;
        const other = clip[k].find((h) => near(h, hand));
        if (other) same.push(other);
      }
      return hand.map((_, p) => [0, 1, 2].map((c) => same.reduce((s, h) => s + h[p][c], 0) / same.length));
    }),
  );
  return smooth.map((f) => ({
    hands: f.map((h) => h.map(([x, y, z]) => [q(x), q(y), Math.round(z * 1000)])),
  }));
}

// Средняя рамка лица по кадрам, где лицо найдено: голова почти не двигается,
// а средняя рамка не дрожит. null — лица нет ни в одном кадре.
export function demoHead(frames) {
  const boxes = frames.map((f) => f.face?.box).filter(Boolean);
  if (!boxes.length) return null;
  return [0, 1, 2, 3].map((k) => q(boxes.reduce((s, b) => s + b[k], 0) / boxes.length));
}

export function validateWordDemo(demo) {
  const ok =
    demo?.format === FORMAT &&
    demo.fps > 0 &&
    Object.values(demo.words ?? {}).every(
      (w) =>
        w.aspect > 0 &&
        (w.head === null || w.head?.length === 4) &&
        w.frames.every((f) => f.hands.every((h) => h.length === 21 && h.every((p) => p.length === 3))),
    );
  if (!ok) throw new Error('Файл анимации жестов повреждён или другого формата');
  return demo;
}

export async function loadWordDemo(url = WORD_DEMO_URL) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Анимация жестов не загрузилась: ${res.status}`);
  return validateWordDemo(await res.json());
}

// --- Геометрия: всё в единицах высоты кадра (x умножен на aspect) ------------

// Тони: голова по рамке лица, плечи и туловище ниже. Если лица нет —
// голова над областью рук.
export function tonyLayout(entry) {
  const a = entry.aspect;
  let cx;
  let cy;
  let fh;
  if (entry.head) {
    const [x, y, w, h] = entry.head.map((v) => v / 1000);
    cx = (x + w / 2) * a;
    cy = y + h / 2;
    fh = h;
  } else {
    const pts = entry.frames.flatMap((f) => f.hands.flat());
    const xs = pts.map((p) => (p[0] / 1000) * a);
    const ys = pts.map((p) => p[1] / 1000);
    cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    fh = 0.3;
    cy = Math.min(...ys) - fh;
  }
  const head = { cx, cy, rx: fh * 0.82, ry: fh * 0.72 };
  const shoulderY = cy + fh * 0.95;
  const shoulderHalf = fh * 1.15;
  return {
    size: fh,
    head,
    shoulders: [
      [cx - shoulderHalf, shoulderY],
      [cx + shoulderHalf, shoulderY],
    ],
    torso: { cx, top: cy + fh * 0.6, bottom: cy + fh * 3, half: fh * 1.35 },
  };
}

const PAD = 0.06;
// Область рисунка: голова с ушами, плечи и все положения лапок.
export function demoBox(entry) {
  const L = tonyLayout(entry);
  let x0 = L.head.cx - L.head.rx;
  let x1 = L.head.cx + L.head.rx;
  let y0 = L.head.cy - L.head.ry * 1.5; // уши
  let y1 = L.head.cy + L.size * 2;
  for (const [x, y] of L.shoulders) {
    x0 = Math.min(x0, x - L.size * 0.3);
    x1 = Math.max(x1, x + L.size * 0.3);
    y1 = Math.max(y1, y);
  }
  for (const f of entry.frames) {
    for (const h of f.hands) {
      for (const [x, y] of h) {
        x0 = Math.min(x0, (x / 1000) * entry.aspect);
        x1 = Math.max(x1, (x / 1000) * entry.aspect);
        y0 = Math.min(y0, y / 1000);
        y1 = Math.max(y1, y / 1000);
      }
    }
  }
  const pad = PAD * Math.max(x1 - x0, y1 - y0);
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

// --- Рисунок -----------------------------------------------------------------

export const TONY = {
  fur: '#9b82ff',
  furDark: '#7c5cff',
  belly: '#efe9ff',
  outline: '#3d2a80',
  ear: '#ff9fbf',
  eye: '#2b2250',
  nose: '#ff6f9f',
  paw: '#c4b5ff', // лапки светлее туловища, чтобы их было видно на его фоне
  paw2: '#b6a4ff', // вторая лапка чуть другого оттенка
  bean: '#ff9fbf', // подушечки на кончиках пальцев
};

// Пальцы (точки MediaPipe) и их толщина в долях размера ладони.
const FINGER_CHAINS = [
  { points: [1, 2, 3, 4], width: 0.4 },
  { points: [5, 6, 7, 8], width: 0.34 },
  { points: [9, 10, 11, 12], width: 0.35 },
  { points: [13, 14, 15, 16], width: 0.33 },
  { points: [17, 18, 19, 20], width: 0.29 },
];
const PALM = [0, 1, 2, 5, 9, 13, 17];
const TIP_TAPER = 0.82;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]) || 1;

function path(ctx, pts, close = false) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
  if (close) ctx.closePath();
}

// Фигура с контуром: сначала толще цветом контура, потом заливка.
function outlined(line, draw, fill, outline) {
  draw(2 * line, outline);
  draw(0, fill);
}

// Лапка из 21 точки (пиксели canvas, z — глубина): ладонь и пальцы рисуются
// от дальних к ближним, у каждой части свой контур — видно, что впереди.
export function drawPaw(ctx, pts, color = TONY.paw) {
  const size = len(sub(pts[9], pts[0]));
  const line = Math.max(1.5, size * 0.07);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const zOf = (ids) => ids.reduce((s, i) => s + (pts[i][2] ?? 0), 0) / ids.length;

  const parts = [];
  const palm = PALM.map((i) => pts[i]);
  parts.push({
    z: zOf(PALM),
    draw: (extra, c) => {
      ctx.fillStyle = c;
      ctx.strokeStyle = c;
      path(ctx, palm, true);
      ctx.fill();
      ctx.lineWidth = size * 0.34 + extra;
      ctx.stroke();
    },
  });
  for (const f of FINGER_CHAINS) {
    const n = f.points.length - 1;
    const segs = [];
    for (let k = 0; k < n; k++) {
      const w = f.width * size * (1 - ((1 - TIP_TAPER) * k) / (n - 1));
      segs.push([pts[f.points[k]], pts[f.points[k + 1]], w]);
    }
    const tip = f.points[n];
    parts.push({
      z: zOf(f.points.slice(1)),
      draw: (extra, c) => {
        ctx.strokeStyle = c;
        for (const [a, b, w] of segs) {
          ctx.lineWidth = w + extra;
          path(ctx, [a, b]);
          ctx.stroke();
        }
      },
      after: () => {
        // Подушечка на кончике пальца.
        const w = f.width * size * TIP_TAPER;
        const d = sub(pts[tip], pts[tip - 1]);
        const at = [pts[tip][0] - (d[0] / len(d)) * w * 0.1, pts[tip][1] - (d[1] / len(d)) * w * 0.1];
        ctx.fillStyle = TONY.bean;
        ctx.beginPath();
        ctx.arc(at[0], at[1], w * 0.28, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }
  parts.sort((a, b) => b.z - a.z); // дальние (больше z) — первыми
  for (const p of parts) {
    outlined(line, p.draw, color, TONY.outline);
    p.after?.();
  }
}

// Туловище и голова Тони.
function drawTonyBody(ctx, L, toPx, scale) {
  const S = L.size * scale; // размер головы в пикселях
  const line = Math.max(2, S * 0.035);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Туловище: скруглённая трапеция от плеч вниз, с животиком.
  const { cx, top, bottom, half } = L.torso;
  const body = [
    toPx([cx - half * 0.7, top]),
    toPx([cx + half * 0.7, top]),
    toPx([cx + half, bottom]),
    toPx([cx - half, bottom]),
  ];
  outlined(
    line,
    (extra, c) => {
      ctx.fillStyle = c;
      ctx.strokeStyle = c;
      path(ctx, body, true);
      ctx.fill();
      ctx.lineWidth = S * 0.5 + extra;
      ctx.stroke();
    },
    TONY.fur,
    TONY.outline,
  );
  const [bx, by] = toPx([cx, top + (bottom - top) * 0.5]);
  ctx.fillStyle = TONY.belly;
  ctx.beginPath();
  ctx.ellipse(bx, by, half * 0.55 * scale, (bottom - top) * 0.32 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Уши: треугольники с розовой серединкой.
  const { head } = L;
  const [hx, hy] = toPx([head.cx, head.cy]);
  const rx = head.rx * scale;
  const ry = head.ry * scale;
  for (const s of [-1, 1]) {
    const ear = [
      [hx + s * rx * 0.2, hy - ry * 0.8],
      [hx + s * rx * 0.92, hy - ry * 1.42],
      [hx + s * rx * 0.95, hy - ry * 0.3],
    ];
    outlined(
      line,
      (extra, c) => {
        ctx.fillStyle = c;
        ctx.strokeStyle = c;
        ctx.lineWidth = S * 0.1 + extra;
        path(ctx, ear, true);
        ctx.fill();
        ctx.stroke();
      },
      TONY.furDark,
      TONY.outline,
    );
    const mid = [(ear[0][0] + ear[1][0] + ear[2][0]) / 3, (ear[0][1] + ear[1][1] + ear[2][1]) / 3];
    ctx.fillStyle = TONY.ear;
    path(ctx, ear.map(([x, y]) => [mid[0] + (x - mid[0]) * 0.55, mid[1] + (y - mid[1]) * 0.55]), true);
    ctx.fill();
  }

  // Голова.
  ctx.fillStyle = TONY.outline;
  ctx.beginPath();
  ctx.ellipse(hx, hy, rx + line, ry + line, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TONY.fur;
  ctx.beginPath();
  ctx.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Глаза с бликом, щёчки, усы.
  for (const s of [-1, 1]) {
    const ex = hx + s * rx * 0.38;
    const ey = hy - ry * 0.08;
    ctx.fillStyle = TONY.eye;
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx * 0.15, ry * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex + rx * 0.05, ey - ry * 0.08, rx * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = TONY.ear;
    ctx.beginPath();
    ctx.arc(hx + s * rx * 0.62, hy + ry * 0.32, rx * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = TONY.outline;
    ctx.lineWidth = Math.max(1, line * 0.6);
    for (const [dy0, dy1] of [[0.16, 0.08], [0.28, 0.32]]) {
      path(ctx, [
        [hx + s * rx * 0.55, hy + ry * dy0],
        [hx + s * rx * 1.18, hy + ry * dy1],
      ]);
      ctx.stroke();
    }
  }
  // Нос и рот «ω».
  ctx.fillStyle = TONY.nose;
  path(
    ctx,
    [
      [hx - rx * 0.09, hy + ry * 0.15],
      [hx + rx * 0.09, hy + ry * 0.15],
      [hx, hy + ry * 0.27],
    ],
    true,
  );
  ctx.fill();
  ctx.strokeStyle = TONY.outline;
  ctx.lineWidth = Math.max(1.5, line * 0.8);
  ctx.beginPath();
  ctx.moveTo(hx - rx * 0.17, hy + ry * 0.32);
  ctx.quadraticCurveTo(hx - rx * 0.08, hy + ry * 0.46, hx, hy + ry * 0.29);
  ctx.quadraticCurveTo(hx + rx * 0.08, hy + ry * 0.46, hx + rx * 0.17, hy + ry * 0.32);
  ctx.stroke();
}

// Лапа от плеча к запястью: плечо и предплечье, локоть опущен вниз-наружу.
function drawArm(ctx, shoulder, wrist, width) {
  const d = sub(wrist, shoulder);
  const out = shoulder[0] < wrist[0] ? -1 : 1;
  const elbow = [shoulder[0] + d[0] * 0.5 + out * len(d) * 0.12, shoulder[1] + d[1] * 0.5 + len(d) * 0.22];
  outlined(
    Math.max(1.5, width * 0.1),
    (extra, c) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = width + extra;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      path(ctx, [shoulder, elbow, wrist]);
      ctx.stroke();
    },
    TONY.fur,
    TONY.outline,
  );
}

// Один кадр: Тони, потом лапы и лапки — поверх тела и головы.
export function drawDemoFrame(ctx, entry, i, box = demoBox(entry)) {
  const { width: W, height: H } = ctx.canvas;
  const scale = Math.min(W / box.w, H / box.h);
  const ox = (W - box.w * scale) / 2 - box.x * scale;
  const oy = (H - box.h * scale) / 2 - box.y * scale;
  const toPx = ([x, y]) => [ox + x * scale, oy + y * scale];
  const handPx = ([x, y, z]) => [ox + (x / 1000) * entry.aspect * scale, oy + (y / 1000) * scale, z];
  const L = tonyLayout(entry);

  ctx.clearRect(0, 0, W, H);
  drawTonyBody(ctx, L, toPx, scale);
  const headX = toPx([L.head.cx, 0])[0];
  entry.frames[i].hands.forEach((hand, k) => {
    const pts = hand.map(handPx);
    const shoulder = toPx(L.shoulders[pts[0][0] < headX ? 0 : 1]);
    drawArm(ctx, shoulder, pts[0], len(sub(pts[9], pts[0])) * 0.8);
    drawPaw(ctx, pts, k ? TONY.paw2 : TONY.paw);
  });
}

// Скорость «Медленно» — доля обычной.
export const SLOW_SPEED = 0.5;

// Проигрыватель на canvas: повторяет жест по кругу, пока не вызван stop().
// Рисует так же зеркально, как камера на странице (CSS у canvas).
// setSpeed(k) — скорость (1 — как в записи, SLOW_SPEED — медленно).
export function playSignDemo(canvas, entry, fps, { loopPauseMs = 700, speed = 1 } = {}) {
  const ctx = canvas.getContext('2d');
  const box = demoBox(entry);
  const total = (entry.frames.length / fps) * 1000 + loopPauseMs;
  let raf = 0;
  let prev = performance.now();
  let t = 0;
  let shown = -1;

  function draw(now) {
    t = (t + (now - prev) * speed) % total;
    prev = now;
    const i = Math.min(entry.frames.length - 1, Math.floor((t / 1000) * fps));
    if (i !== shown) {
      drawDemoFrame(ctx, entry, i, box);
      shown = i;
    }
    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
  return {
    stop() {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    restart() {
      t = 0;
    },
    setSpeed(k) {
      speed = k;
    },
    get speed() {
      return speed;
    },
  };
}
