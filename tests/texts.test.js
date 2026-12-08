import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOME_TEXTS, REMINDER_TEXTS, SIGNS_TEXTS } from '../src/texts.js';

// Все строки набора текстов; функции вызываются с примерными аргументами.
function allStrings(texts) {
  return Object.values(texts).map((t) => (typeof t === 'function' ? t('М', 62) : t));
}

test('тексты главной: нет оценок правильности', () => {
  const banned = /правильн|верно|неверн|ошиб|молодец|отлично|успех|получилось/i;
  for (const s of [...allStrings(HOME_TEXTS), ...allStrings(REMINDER_TEXTS), ...allStrings(SIGNS_TEXTS)]) {
    assert.ok(!banned.test(s), `оценка в тексте: ${s}`);
  }
});

test('тексты главной: нет описаний формы руки и пальцев', () => {
  const shape = /пал(ец|ьц)|ладон|кулак|согн|выпрям|разогн|кисть/i;
  for (const s of [...allStrings(HOME_TEXTS), ...allStrings(REMINDER_TEXTS), ...allStrings(SIGNS_TEXTS)]) {
    assert.ok(!shape.test(s), `текст о форме руки: ${s}`);
  }
});

test('тексты главной: результат модели и сведения о модели', () => {
  assert.equal(HOME_TEXTS.modelResult('М', 62), 'Тони считает: М, 62%');
  assert.match(HOME_TEXTS.modelInfo, /Bukva.*не проверена.*25 статических букв/s);
  assert.equal(HOME_TEXTS.experimentBadge, 'Эксперимент');
});

test('главная: бейдж «Эксперимент» в разметке и не скрыт', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const tag = html.match(/<[^>]*id="experiment-badge"[^>]*>/)?.[0];
  assert.ok(tag, 'нет элемента experiment-badge');
  assert.ok(!/hidden|display:\s*none|aria-hidden/.test(tag), `бейдж скрыт: ${tag}`);
  const js = readFileSync(new URL('../src/home.js', import.meta.url), 'utf8');
  assert.ok(!/badge[^\n]*(hidden|remove|display)/i.test(js), 'home.js не должен скрывать бейдж');
});

test('вкладка «Слова»: название жеста всегда в кавычках — это слово, а не оценка', () => {
  assert.equal(SIGNS_TEXTS.result('верно', 71), 'Тони считает: «верно», 71%');
  assert.equal(SIGNS_TEXTS.current('верно'), 'Слово: «верно»');
  assert.equal(SIGNS_TEXTS.cheerNew('верно'), 'Новая наклейка: «верно»!');
  assert.equal(SIGNS_TEXTS.cheerSaw('верно'), 'Модель узнала: «верно»!');
  assert.match(SIGNS_TEXTS.info, /эксперимент/i);
});
