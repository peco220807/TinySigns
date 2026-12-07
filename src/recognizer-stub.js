// ЗАГЛУШКА распознавания букв. Настоящая модель пока не подключена.
//
// Интерфейс, который потом реализует модель:
//   recognize(hand) → { letter, confidence } | null
//     hand — ответ MediaPipe Hand Landmarker за кадр (landmarks, worldLandmarks,
//            handedness); null — если руки нет;
//     letter — одна из STATIC_LETTERS, confidence — от 0 до 1.
//   reset() — начать заново (например, ученик перешёл к другой букве).
//
// Заглушка ничего не распознаёт: она подглядывает в букву, которую сейчас
// тренирует ученик (getTarget), и выдаёт правдоподобные числа, чтобы можно
// было проверить интерфейс. Настоящая модель target не получает.

import { STATIC_LETTERS, isHardLetter } from './letters.js';

const WARMUP_FRAMES = 15; // первые кадры с рукой — «модель ещё не уверена»

export function createStubRecognizer({ getTarget = () => null, random = Math.random } = {}) {
  let frames = 0;
  let lastTarget = null;
  let visitBase = 0;

  const pick = (list) => list[Math.floor(random() * list.length)];

  function startVisit(target) {
    lastTarget = target;
    frames = 0;
    // У сложных букв уверенность ниже и чаще не дотягивает до порога.
    visitBase = isHardLetter(target) ? 0.45 + random() * 0.3 : 0.65 + random() * 0.25;
  }

  return {
    isStub: true,
    reset() {
      frames = 0;
      lastTarget = null;
    },
    recognize(hand) {
      if (!hand?.landmarks?.length) {
        frames = 0;
        return null;
      }
      const target = getTarget();
      // Новая буква или рука снова появилась в кадре — новая попытка.
      if (target !== lastTarget || frames === 0) startVisit(target);
      frames += 1;

      if (!target || frames <= WARMUP_FRAMES) {
        const others = STATIC_LETTERS.filter((l) => l !== target);
        return { letter: pick(others), confidence: 0.2 + random() * 0.2 };
      }
      const jitter = (random() - 0.5) * 0.06;
      return { letter: target, confidence: Math.min(0.99, Math.max(0, visitBase + jitter)) };
    },
  };
}
