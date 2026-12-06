import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLesson, createSuccessTracker, resolveLetter } from '../src/lesson.js';

const A = { id: 'a', letter: 'А' };
const B = { id: 'b', letter: 'Б' };
const C = { id: 'c', letter: null };

test('урок начинается с первой буквы', () => {
  const lesson = createLesson([A, B]);
  assert.equal(lesson.current, A);
  assert.equal(lesson.finished, false);
});

test('пустой урок: буквы нет, next ничего не ломает', () => {
  const lesson = createLesson([]);
  assert.equal(lesson.current, null);
  lesson.next();
  assert.equal(lesson.current, null);
  assert.equal(lesson.finished, false);
});

test('next идёт по порядку, после последней — урок пройден', () => {
  const lesson = createLesson([A, B]);
  lesson.markPassed();
  lesson.next();
  assert.equal(lesson.current, B);
  lesson.next();
  assert.equal(lesson.finished, true);
  assert.equal(lesson.current, null);
  assert.deepEqual(lesson.summary(), { passed: 1, total: 2 });
});

test('пропуск не засчитывает букву', () => {
  const lesson = createLesson([A, B]);
  lesson.next();
  assert.equal(lesson.isPassed('a'), false);
});

test('markPassed засчитывает букву один раз', () => {
  const lesson = createLesson([A, B]);
  lesson.markPassed();
  lesson.markPassed();
  assert.deepEqual(lesson.summary(), { passed: 1, total: 2 });
});

test('select выбирает букву и снимает «урок пройден»', () => {
  const lesson = createLesson([A, B]);
  lesson.next();
  lesson.next();
  assert.equal(lesson.select('a'), true);
  assert.equal(lesson.finished, false);
  assert.equal(lesson.current, A);
  assert.equal(lesson.select('zzz'), false);
});

test('restart сбрасывает засчитанные буквы', () => {
  const lesson = createLesson([A, B]);
  lesson.markPassed();
  lesson.next();
  lesson.next();
  lesson.restart();
  assert.equal(lesson.current, A);
  assert.deepEqual(lesson.summary(), { passed: 0, total: 2 });
});

test('startIndex = -1: буква не выбрана до выбора пользователем', () => {
  const lesson = createLesson([A, B], -1);
  assert.equal(lesson.current, null);
  lesson.select('b');
  assert.equal(lesson.current, B);
});

test('resolveLetter: найдена, нет эталона, не указана', () => {
  assert.deepEqual(resolveLetter([A, B, C], 'б'), { shape: B });
  assert.deepEqual(resolveLetter([A, B, C], 'Ж'), { missing: 'Ж' });
  assert.deepEqual(resolveLetter([A, B, C], null), {});
  assert.deepEqual(resolveLetter([A, B, C], '  '), {});
});

test('успех засчитывается, когда OK держится holdMs подряд', () => {
  const t = createSuccessTracker(1500);
  assert.equal(t.push(true, 0), false);
  assert.equal(t.push(true, 1499), false);
  assert.equal(t.push(true, 1500), true);
  assert.equal(t.push(true, 3000), false); // только один раз
});

test('перерыв в OK сбрасывает отсчёт', () => {
  const t = createSuccessTracker(1500);
  t.push(true, 0);
  t.push(false, 1000);
  assert.equal(t.push(true, 1100), false);
  assert.equal(t.push(true, 2500), false);
  assert.equal(t.push(true, 2600), true);
});

test('reset позволяет засчитать снова', () => {
  const t = createSuccessTracker(100);
  t.push(true, 0);
  assert.equal(t.push(true, 100), true);
  t.reset();
  t.push(true, 200);
  assert.equal(t.push(true, 300), true);
});
