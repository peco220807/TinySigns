// Сравнение формы руки в кадре с эталоном. Проверяется только форма руки
// в кадре, а не правильность жеста для языка в целом.
//
// Результат: { code, finger?, target? }
//   HAND_NOT_VISIBLE     — руки нет в кадре;
//   PALM_TURNED          — ладонь повёрнута не так (target — нужный поворот);
//   FINGER_NOT_STRAIGHT  — палец согнут сильнее, чем в эталоне;
//   FINGER_NOT_BENT      — палец согнут слабее, чем в эталоне;
//   OK                   — форма руки совпадает с эталоном.

import { FINGERS, PALM_THRESHOLDS, thresholdsFor } from './handshape.js';

// Запас в градусах сверх порогов: чтобы дрожание точек у границы
// не превращалось в ошибку.
export const TOLERANCE = 10;

// Допустимый диапазон сгибания пальца для состояния из эталона.
export function allowedFlexion(finger, state) {
  const t = thresholdsFor(finger);
  if (state === 'straight') return { min: 0, max: t.straight + TOLERANCE };
  if (state === 'half') return { min: t.straight - TOLERANCE, max: t.bent + TOLERANCE };
  return { min: t.bent - TOLERANCE, max: Infinity };
}

export function palmMatches(angle, target) {
  const t = PALM_THRESHOLDS;
  if (target === 'toward_camera') return angle < t.toward + TOLERANCE;
  if (target === 'away_from_camera') return angle > t.away - TOLERANCE;
  return angle > t.toward - TOLERANCE && angle < t.away + TOLERANCE;
}

// Порядок проверки: рука в кадре → поворот ладони → пальцы.
// Из ошибок пальцев выбираем самую большую: одна подсказка за раз.
export function checkShape(shape, reference) {
  if (!shape) return { code: 'HAND_NOT_VISIBLE' };

  if (!palmMatches(shape.palm.angle, reference.palm)) {
    return { code: 'PALM_TURNED', target: reference.palm };
  }

  let worst = null;
  for (const finger of FINGERS) {
    const { flexion } = shape.fingers[finger];
    const { min, max } = allowedFlexion(finger, reference.fingers[finger]);
    let error = null;
    if (flexion > max) error = { code: 'FINGER_NOT_STRAIGHT', finger, by: flexion - max };
    else if (flexion < min) error = { code: 'FINGER_NOT_BENT', finger, by: min - flexion };
    if (error && (!worst || error.by > worst.by)) worst = error;
  }
  if (worst) return { code: worst.code, finger: worst.finger };

  return { code: 'OK' };
}

// Ключ результата: одинаковые подсказки дают одинаковый ключ.
export function resultKey(result) {
  return [result.code, result.finger ?? '', result.target ?? ''].join(':');
}
