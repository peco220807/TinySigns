// Язык главной страницы: русский (ru) или казахский (kk).
// Выбор хранится в localStorage этого браузера (через src/storage.js) и
// применяется без перезагрузки: applyTexts подменяет тексты в texts.js,
// а страница перерисовывается по onLangChange.

import { applyTexts } from './texts.js';

export const LANGS = ['ru', 'kk'];
export const DEFAULT_LANG = 'ru';
const STORAGE_KEY = 'lang';

let current = DEFAULT_LANG;
const listeners = new Set();

export function normalizeLang(lang) {
  return LANGS.includes(lang) ? lang : DEFAULT_LANG;
}

export function currentLang() {
  return current;
}

// Язык, на который переключит кнопка.
export function otherLang(lang = current) {
  return lang === 'kk' ? 'ru' : 'kk';
}

export function setLang(lang, storage = null) {
  current = normalizeLang(lang);
  applyTexts(current);
  storage?.set(STORAGE_KEY, current);
  for (const fn of listeners) fn(current);
  return current;
}

// Язык из хранилища; без записи — русский.
export function loadLang(storage) {
  return setLang(storage?.get(STORAGE_KEY, DEFAULT_LANG) ?? DEFAULT_LANG);
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
