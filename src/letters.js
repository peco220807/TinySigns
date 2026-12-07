// Буквы дактиля для главной страницы.

// Буквы, которые показываются движением: признаки одного кадра их не
// описывают, поэтому в тренировке и в словах их нет (список — из статьи
// Bukva, см. experiments/README.md).
export const FORBIDDEN_LETTERS = Object.freeze([...'ДЁЗЙЦЩЪЬ']);

// 25 статических букв, которые распознаёт модель.
export const STATIC_LETTERS = Object.freeze([...'АБВГЕЖИКЛМНОПРСТУФХЧШЫЭЮЯ']);

// Сложные буквы: модель различает их хуже остальных
// (experiments/results/metrics.md). Это про модель, а не про жест.
export const HARD_LETTERS = Object.freeze(['М', 'Е', 'Т']);

export const isHardLetter = (letter) => HARD_LETTERS.includes(letter);

// Слово годится, если состоит только из статических букв.
export function isValidWord(word) {
  return typeof word === 'string' && word.length > 0 && [...word].every((c) => STATIC_LETTERS.includes(c));
}
