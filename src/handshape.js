// Форма руки по точкам MediaPipe: сгибание пальцев и поворот ладони.
// Только вычисления, без DOM: модуль работает и в браузере, и в тестах Node.
//
// Нумерация точек MediaPipe: 0 — запястье; большой 1–4; указательный 5–8;
// средний 9–12; безымянный 13–16; мизинец 17–20.

import { cross, jointFlexion, normalize, sub } from './geometry.js';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];

// Цепочки точек: сгибание считается в каждой внутренней точке цепочки.
// Для большого пальца берём суставы MCP (2) и IP (3): движение в CMC (1)
// сложное и плохо отделяется от поворота кисти.
const CHAINS = {
  thumb: [1, 2, 3, 4],
  index: [0, 5, 6, 7, 8],
  middle: [0, 9, 10, 11, 12],
  ring: [0, 13, 14, 15, 16],
  pinky: [0, 17, 18, 19, 20],
};

// Пороги суммарного сгибания пальца, в градусах.
//   flexion < straight          → 'straight' (прямой)
//   straight ≤ flexion < bent   → 'half'     (полусогнут)
//   flexion ≥ bent              → 'bent'     (согнут)
//
// Калибровка 2026-12-07 по панели отладки (?debug): один человек, правая рука,
// одна веб-камера. MediaPipe даже прямым пальцам даёт 20–35° в суставах.
//   открытая ладонь: большой 23–29°, длинные 33–66°
//   кулак:           большой 115°,   длинные 209–243°
// Пороги стоят с запасом от этих значений. Перепроверить на записях носителей.
export const FLEXION_THRESHOLDS = {
  thumb: { straight: 40, bent: 90 },
  long: { straight: 80, bent: 150 },
};

// Поворот ладони: угол между нормалью ладони и направлением на камеру.
//   angle < toward → 'toward_camera'; angle > away → 'away_from_camera'; иначе 'side'.
export const PALM_THRESHOLDS = { toward: 50, away: 130 };

export function thresholdsFor(finger) {
  return finger === 'thumb' ? FLEXION_THRESHOLDS.thumb : FLEXION_THRESHOLDS.long;
}

export function fingerFlexion(points, finger) {
  const chain = CHAINS[finger];
  let sum = 0;
  for (let i = 1; i < chain.length - 1; i++) {
    sum += jointFlexion(points[chain[i - 1]], points[chain[i]], points[chain[i + 1]]);
  }
  return sum;
}

export function flexionState(finger, flexion) {
  const t = thresholdsFor(finger);
  if (flexion < t.straight) return 'straight';
  if (flexion < t.bent) return 'half';
  return 'bent';
}

// Метка руки от MediaPipe. Мы передаём кадр без зеркала (зеркалим только
// картинку через CSS). Проверено на фото с известными руками
// (tests/fixtures/woman_hands.json): метка совпадает с настоящей рукой.
export function handFromLabel(label) {
  if (label === 'Left') return 'left';
  if (label === 'Right') return 'right';
  return null;
}

// Нормаль ладони: векторное произведение (запястье → основание указательного)
// × (запястье → основание мизинца). Ось z MediaPipe направлена от камеры,
// поэтому «к камере» — это −z. Для левой руки нормаль смотрит в обратную сторону.
export function palmDirection(points, hand) {
  const n = normalize(cross(sub(points[5], points[0]), sub(points[17], points[0])));
  const towardCamera = hand === 'left' ? n.z : -n.z;
  const angle = (Math.acos(Math.min(1, Math.max(-1, towardCamera))) * 180) / Math.PI;
  let facing = 'side';
  if (angle < PALM_THRESHOLDS.toward) facing = 'toward_camera';
  else if (angle > PALM_THRESHOLDS.away) facing = 'away_from_camera';
  return { facing, angle };
}

// Форма руки из результата HandLandmarker для руки с номером i, или null.
// Используем worldLandmarks: 3D-координаты в метрах относительно центра кисти,
// они не зависят от расстояния до камеры.
export function analyzeHand(result, i = 0) {
  const points = result?.worldLandmarks?.[i];
  if (!points || points.length < 21) return null;

  const label = result.handedness?.[i]?.[0]?.categoryName;
  const hand = handFromLabel(label);

  const fingers = {};
  for (const finger of FINGERS) {
    const flexion = fingerFlexion(points, finger);
    fingers[finger] = { flexion, state: flexionState(finger, flexion) };
  }

  return { hand, fingers, palm: palmDirection(points, hand) };
}
