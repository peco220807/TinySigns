// Запись жеста слова по отсчёту, без DOM: отсчёт → запись → готово.
// Записываются только кадры с точками рук (формат word-model.js), в памяти;
// видео не сохраняется. После «готово» кадры отдаются один раз и забываются.
//
//   const rec = createSignRecorder({ countdownMs, recordMs });
//   rec.start(now);
//   rec.push(frame, now) → { state, secondsLeft, progress, frames?, handFrames? }
//     state: 'idle' | 'countdown' | 'recording' | 'done'
//     secondsLeft — для отсчёта: 3, 2, 1;
//     progress — доля записи 0…1;
//     frames, handFrames — только в ответе со state 'done'.

export function createSignRecorder({ countdownMs = 3000, recordMs = 4000 } = {}) {
  let state = 'idle';
  let startedAt = 0;
  let frames = [];
  let handFrames = 0;

  return {
    get state() {
      return state;
    },
    start(now) {
      state = 'countdown';
      startedAt = now;
      frames = [];
      handFrames = 0;
    },
    cancel() {
      state = 'idle';
      frames = [];
      handFrames = 0;
    },
    push(frame, now) {
      if (state === 'idle') return { state };
      const elapsed = now - startedAt;
      if (elapsed < countdownMs) {
        state = 'countdown';
        return { state, secondsLeft: Math.ceil((countdownMs - elapsed) / 1000), progress: 0 };
      }
      if (elapsed < countdownMs + recordMs) {
        state = 'recording';
        if (frame) {
          frames.push(frame);
          if (frame.hands?.length) handFrames += 1;
        }
        return { state, secondsLeft: 0, progress: (elapsed - countdownMs) / recordMs };
      }
      const out = { state: 'done', secondsLeft: 0, progress: 1, frames, handFrames };
      state = 'idle';
      frames = [];
      handFrames = 0;
      return out;
    },
  };
}
