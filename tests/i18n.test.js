import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOME_TEXTS, SIGNS_TEXTS, CAMERA_TEXTS, TEXT_SETS } from '../src/texts.js';
import { SIGN_LABELS_KK } from '../src/texts-kk.js';
import { createStorage } from '../src/storage.js';
import { currentLang, loadLang, normalizeLang, onLangChange, otherLang, setLang } from '../src/i18n.js';
import { signLabel, sortSigns } from '../src/signs.js';

function allStrings(texts) {
  return Object.values(texts).map((t) => (typeof t === 'function' ? t('М', 62) : t));
}

function memoryBackend() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
}

test('казахские тексты: те же ключи и те же типы, что у русских', () => {
  for (const name of Object.keys(TEXT_SETS.ru)) {
    const ru = TEXT_SETS.ru[name];
    const kk = TEXT_SETS.kk[name];
    assert.deepEqual(Object.keys(kk).sort(), Object.keys(ru).sort(), `ключи набора ${name}`);
    for (const key of Object.keys(ru)) {
      assert.equal(typeof kk[key], typeof ru[key], `${name}.${key}`);
      if (typeof ru[key] === 'string') assert.ok(kk[key].length > 0, `${name}.${key} пустой`);
    }
  }
});

test('казахские тексты: нет оценок правильности', () => {
  const banned = /дұрыс|бұрыс|қате|жарайсың|керемет|тамаша|жақсы|сәтті|бәрекелді|жеңіс/i;
  const { home, signs, reminders } = TEXT_SETS.kk;
  for (const s of [...allStrings(home), ...allStrings(signs), ...allStrings(reminders)]) {
    assert.ok(!banned.test(s), `оценка в тексте: ${s}`);
  }
});

test('казахские тексты: нет описаний формы пальцев и ладони', () => {
  const shape = /саусақ|алақан|жұдырық|бүгіл|бүгу|түзу|білек/i;
  const { home, signs, reminders } = TEXT_SETS.kk;
  for (const s of [...allStrings(home), ...allStrings(signs), ...allStrings(reminders)]) {
    assert.ok(!shape.test(s), `текст о форме руки: ${s}`);
  }
});

test('казахские тексты: название жеста в кавычках, РЖЯ названа, бейдж есть', () => {
  const { home, signs } = TEXT_SETS.kk;
  assert.equal(signs.result('дұрыс', 71), 'Тонидің ойынша: «дұрыс», 71%');
  assert.equal(signs.current('дұрыс'), 'Сөз: «дұрыс»');
  assert.match(home.parentsModelText, /орыс ымдау тілінің \(РЖЯ\)/);
  assert.match(signs.info, /тәжірибе/i);
  assert.ok(home.experimentBadge.length > 0);
});

test('applyTexts через setLang: живые наборы меняют язык и возвращаются', () => {
  try {
    setLang('kk');
    assert.equal(HOME_TEXTS.parentsButton, 'Ата-аналарға');
    assert.equal(SIGNS_TEXTS.watch, 'Ымды көру');
    assert.equal(CAMERA_TEXTS.off, 'Камера өшірулі.');
    assert.equal(currentLang(), 'kk');
  } finally {
    setLang('ru');
  }
  assert.equal(HOME_TEXTS.parentsButton, 'Для родителей');
  assert.equal(CAMERA_TEXTS.off, 'Камера выключена.');
});

test('язык: неизвестный — русский, выбор сохраняется и читается', () => {
  assert.equal(normalizeLang('en'), 'ru');
  assert.equal(otherLang('ru'), 'kk');
  assert.equal(otherLang('kk'), 'ru');
  const backend = memoryBackend();
  const storage = createStorage(backend);
  const seen = [];
  const off = onLangChange((l) => seen.push(l));
  try {
    assert.equal(loadLang(storage), 'ru');
    setLang('kk', storage);
    assert.equal(backend.map.get('tinysigns.lang'), '"kk"');
    assert.equal(loadLang(createStorage(backend)), 'kk');
    assert.deepEqual(seen, ['ru', 'kk', 'kk']);
  } finally {
    off();
    setLang('ru');
  }
});

test('названия жестов на казахском: для каждого слова модели, без скобок', () => {
  const model = JSON.parse(readFileSync(new URL('../public/models/word-model.json', import.meta.url), 'utf8'));
  for (const word of model.words) {
    assert.ok(SIGN_LABELS_KK[word], `нет казахского названия: ${word}`);
    assert.ok(!/[()]/.test(SIGN_LABELS_KK[word]), SIGN_LABELS_KK[word]);
  }
  assert.equal(signLabel('вода', 'kk'), 'су');
  assert.equal(signLabel('вода', 'ru'), 'вода');
  assert.deepEqual(sortSigns(['вода', 'мало', 'вместе'], 'kk'), ['мало', 'вместе', 'вода']);
});

test('главная: кнопка языка рядом с «Для родителей»', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="lang-toggle"[^>]*>[^\n]*\n\s*<button id="parents-open"/);
});
