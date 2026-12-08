// Жесты целых слов (вкладка «Слова»): названия для интерфейса.
// Слова — из файла модели (public/models/word-model.json), там они записаны
// как имена видео: строчными, слитно, без «ё». Здесь — как показывать.
// Название жеста — не оценка: «верно» показывается в кавычках как слово.

const LABELS = {
  каждыйдень: 'каждый день',
  незнаю: 'не знаю',
  еще: 'ещё',
  вперед: 'вперёд',
};

export function signLabel(word) {
  return LABELS[word] ?? word;
}

// Слова в порядке названий (по алфавиту, «ё» рядом с «е»).
export function sortSigns(words) {
  return [...words].sort((a, b) => signLabel(a).localeCompare(signLabel(b), 'ru'));
}
