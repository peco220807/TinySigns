// Защита от мигания подсказок: новый результат показывается, только если
// он держится не меньше holdMs. До этого остаётся прежний.

import { FEEDBACK_HOLD_MS } from './config.js';

export function createStabilizer(holdMs = FEEDBACK_HOLD_MS) {
  let candidateKey = null;
  let candidateSince = 0;
  let stable = null; // { key, value }

  return {
    // key — строка для сравнения, value — что вернуть; now — время в мс.
    push(key, value, now) {
      if (key !== candidateKey) {
        candidateKey = key;
        candidateSince = now;
      }
      if (stable?.key === key) {
        stable.value = value; // тот же результат: обновляем значение
      } else if (now - candidateSince >= holdMs) {
        stable = { key, value };
      }
      return stable?.value ?? null;
    },
    reset() {
      candidateKey = null;
      stable = null;
    },
  };
}
