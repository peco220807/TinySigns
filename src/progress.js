// Прогресс ученика без DOM: имя, потренированные буквы, пройденные слова,
// дни подряд и статистика для блока «Повторить». Хранится через storage.js.
//
// Статистика по букве (stats[буква]):
//   visits     — сколько раз ученик открывал букву (режим «Буквы» или буква в слове);
//   recognized — сколько раз модель распознала эту букву за визит;
//   skipped    — сколько раз ученик ушёл с буквы, не показав руку нужное время.
// Это вывод модели (пока заглушки), а не оценка правильности жеста.

const MAX_DAYS = 400; // сколько дней активности хранить

// Локальная дата в виде ГГГГ-ММ-ДД.
export function localDay(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function shiftDay(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, d + delta));
}

// Дней подряд: серия заканчивается сегодня или вчера (сегодня ещё не занимались).
export function streak(days, today) {
  const set = new Set(days);
  let day = set.has(today) ? today : shiftDay(today, -1);
  let count = 0;
  while (set.has(day)) {
    count += 1;
    day = shiftDay(day, -1);
  }
  return count;
}

export function createProgress(storage, { today = () => localDay() } = {}) {
  const load = () => ({
    name: '',
    letters: [],
    words: [],
    days: [],
    stats: {},
    ...storage.get('progress', {}),
  });
  let data = load();

  function save() {
    storage.set('progress', data);
  }

  function touchDay() {
    const day = today();
    if (!data.days.includes(day)) {
      data.days = [...data.days, day].sort().slice(-MAX_DAYS);
    }
  }

  function stat(letter) {
    data.stats[letter] ??= { visits: 0, recognized: 0, skipped: 0 };
    return data.stats[letter];
  }

  return {
    get name() {
      return data.name;
    },
    setName(name) {
      data.name = String(name).trim().slice(0, 40);
      save();
    },
    // Ученик показывал руку на этой букве нужное время.
    markLetterPracticed(letter) {
      if (!data.letters.includes(letter)) data.letters = [...data.letters, letter];
      touchDay();
      save();
    },
    // Модель распознала все буквы слова по порядку.
    markWordPassed(word) {
      if (!data.words.includes(word)) data.words = [...data.words, word];
      touchDay();
      save();
    },
    // Итог визита на букву: распознала ли её модель, тренировал ли ученик.
    recordVisit(letter, { recognized, practiced }) {
      const s = stat(letter);
      s.visits += 1;
      if (recognized) s.recognized += 1;
      if (!practiced) s.skipped += 1;
      save();
    },
    // Сбросить имя и весь прогресс (зона «Для родителей»).
    reset() {
      data = { name: '', letters: [], words: [], days: [], stats: {} };
      save();
    },
    summary() {
      return {
        letters: data.letters.length,
        words: data.words.length,
        streak: streak(data.days, today()),
      };
    },
    isLetterPracticed(letter) {
      return data.letters.includes(letter);
    },
    isWordPassed(word) {
      return data.words.includes(word);
    },
    // Буквы для блока «Повторить»: модель распознавала их реже, чем ученик
    // их открывал, или ученик их пропускал. Сначала — с наибольшим числом
    // таких визитов.
    repeatList(limit = 8) {
      return Object.entries(data.stats)
        .map(([letter, s]) => ({
          letter,
          missed: s.visits - s.recognized,
          skipped: s.skipped,
          score: s.visits - s.recognized + s.skipped,
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || a.letter.localeCompare(b.letter, 'ru'))
        .slice(0, limit);
    },
  };
}
