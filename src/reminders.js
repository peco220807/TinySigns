// Напоминания только о камере и положении руки: рука в кадре, расстояние,
// неподвижность, свет. О форме пальцев и буквах здесь ничего нет.
//
// Коды (тексты — в texts.js, REMINDER_TEXTS):
//   ADD_LIGHT   — кадр слишком тёмный;
//   SHOW_HAND   — руки нет в кадре;
//   MOVE_CLOSER — рука занимает мало места в кадре;
//   HOLD_STILL  — рука быстро двигается.

import { REMINDERS } from './config.js';

// Средняя яркость (0–255) по данным RGBA холста.
export function meanLuma(rgba) {
  let sum = 0;
  const n = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    sum += 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  }
  return n ? sum / n : 0;
}

// Размер руки: бо́льшая сторона прямоугольника вокруг точек (доля кадра).
export function handSize(landmarks) {
  const xs = landmarks.map((p) => p.x);
  const ys = landmarks.map((p) => p.y);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

export function createReminders(settings = REMINDERS) {
  let prev = null; // { landmarks, now }
  let motion = 0; // сглаженная скорость: размеров руки в секунду

  return {
    // landmarks — 21 точка в координатах кадра (0..1) или null;
    // brightness — средняя яркость кадра или null, если не измерена.
    push({ landmarks, brightness = null }, now) {
      if (brightness !== null && brightness < settings.darkLuma) {
        prev = null;
        return 'ADD_LIGHT';
      }
      if (!landmarks) {
        prev = null;
        motion = 0;
        return 'SHOW_HAND';
      }
      const size = handSize(landmarks);
      if (prev && now > prev.now && size > 0) {
        const shift =
          landmarks.reduce((s, p, i) => s + Math.hypot(p.x - prev.landmarks[i].x, p.y - prev.landmarks[i].y), 0) /
          landmarks.length;
        const speed = shift / size / ((now - prev.now) / 1000);
        motion = motion * 0.7 + speed * 0.3;
      }
      prev = { landmarks, now };
      if (size < settings.minHandSize) return 'MOVE_CLOSER';
      if (motion > settings.maxMotion) return 'HOLD_STILL';
      return null;
    },
    reset() {
      prev = null;
      motion = 0;
    },
  };
}
