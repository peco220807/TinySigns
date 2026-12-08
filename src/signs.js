// Жесты целых слов (вкладка «Слова»): названия для интерфейса.
// Слова — из файла модели (public/models/word-model.json), там они записаны
// как имена видео: строчными, слитно, без «ё». Здесь — как показывать.
// Название жеста — не оценка: «верно» показывается в кавычках как слово.
// На казахском — перевод значения жеста (src/texts-kk.js), без скобок.

import { currentLang } from './i18n.js';
import { SIGN_LABELS_KK } from './texts-kk.js';

const LABELS = {
  каждыйдень: 'каждый день',
  незнаю: 'не знаю',
  еще: 'ещё',
  вперед: 'вперёд',
};

export function signLabel(word, lang = currentLang()) {
  if (lang === 'kk') return SIGN_LABELS_KK[word] ?? LABELS[word] ?? word;
  return LABELS[word] ?? word;
}

// Слова в порядке названий (по алфавиту языка; «ё» рядом с «е»).
export function sortSigns(words, lang = currentLang()) {
  const key = (w) => signLabel(w, lang);
  return [...words].sort((a, b) => key(a).localeCompare(key(b), lang));
}
