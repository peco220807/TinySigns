// Персонаж — фиолетовый кот Тони: настроение и реплика в облачке.
// Тони говорит только о камере, о старании и о том, что увидела модель.
// Она не оценивает, правильно ли показан жест.
//
// Настроения (data-mood у корня, анимации — в styles.css):
//   idle  — камера выключена;   sleep — руки нет в кадре;
//   think — есть напоминание о камере или положении руки;
//   watch — рука в кадре;       happy — праздник (наклейка, модель увидела букву, слово).

// Базовое настроение по состоянию камеры и напоминанию.
export function baseMood({ cameraOn, reminder }) {
  if (!cameraOn) return 'idle';
  if (reminder === 'SHOW_HAND') return 'sleep';
  if (reminder) return 'think';
  return 'watch';
}

// root — элемент персонажа, bubble — облачко с текстом.
export function createMascot(root, bubble, { now = () => performance.now(), setTimer = setTimeout } = {}) {
  let base = { mood: 'idle', text: '' };
  let celebrateUntil = 0;

  function render(mood, text) {
    if (root.dataset.mood !== mood) root.dataset.mood = mood;
    if (bubble.textContent !== text) bubble.textContent = text;
  }

  return {
    // Базовое состояние; во время праздника не перебивает его.
    setBase(mood, text) {
      base = { mood, text };
      if (now() >= celebrateUntil) render(mood, text);
    },
    celebrate(text, ms = 1800) {
      celebrateUntil = now() + ms;
      render('happy', text);
      setTimer(() => {
        if (now() >= celebrateUntil) render(base.mood, base.text);
      }, ms + 20);
    },
    // Закончить праздник сейчас и вернуть базовую реплику (смена языка).
    stopCelebrating() {
      celebrateUntil = 0;
      render(base.mood, base.text);
    },
    get celebrating() {
      return now() < celebrateUntil;
    },
  };
}
