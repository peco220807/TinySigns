import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../src/storage.js';
import { createProgress, localDay, streak } from '../src/progress.js';

// Поддельный localStorage.
function fakeLocalStorage({ failOnSet = false } = {}) {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (failOnSet) throw new Error('QuotaExceededError');
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
  };
}

test('storage: сохраняет в localStorage и читает обратно', () => {
  const ls = fakeLocalStorage();
  const s = createStorage(ls);
  s.set('x', { a: 1 });
  assert.equal(s.persistent, true);
  assert.deepEqual(createStorage(ls).get('x'), { a: 1 });
  assert.ok(ls.map.has('tinysigns.x'));
});

test('storage: без localStorage — только память, persistent = false', () => {
  const s = createStorage(null);
  assert.equal(s.persistent, false);
  s.set('x', [1, 2]);
  assert.deepEqual(s.get('x'), [1, 2]);
  assert.equal(s.get('y', 'нет'), 'нет');
});

test('storage: ошибка записи переводит в память и вызывает onFallback один раз', () => {
  let calls = 0;
  const s = createStorage(fakeLocalStorage({ failOnSet: true }), { onFallback: () => (calls += 1) });
  s.set('x', 1);
  s.set('x', 2);
  assert.equal(s.persistent, false);
  assert.equal(calls, 1);
  assert.equal(s.get('x'), 2);
});

test('storage: испорченная запись даёт значение по умолчанию', () => {
  const ls = fakeLocalStorage();
  ls.map.set('tinysigns.x', '{не json');
  assert.equal(createStorage(ls).get('x', 'пусто'), 'пусто');
});

test('localDay: формат ГГГГ-ММ-ДД по местному времени', () => {
  assert.equal(localDay(new Date(2026, 0, 5)), '2026-01-05');
});

test('streak: подряд до сегодня или до вчера, разрыв обнуляет', () => {
  assert.equal(streak([], '2026-12-07'), 0);
  assert.equal(streak(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-07'), 3);
  assert.equal(streak(['2026-12-05', '2026-12-06'], '2026-12-07'), 2);
  assert.equal(streak(['2026-12-04', '2026-12-06', '2026-12-07'], '2026-12-07'), 2);
  assert.equal(streak(['2026-12-05'], '2026-12-07'), 0);
  assert.equal(streak(['2026-11-30', '2026-12-01'], '2026-12-01'), 2); // через месяц
});

test('progress: имя, буквы, слова и дни сохраняются между загрузками', () => {
  const ls = fakeLocalStorage();
  let day = '2026-12-06';
  const p = createProgress(createStorage(ls), { today: () => day });
  p.setName('  Аня  ');
  p.markLetterPracticed('А');
  p.markLetterPracticed('А');
  day = '2026-12-07';
  p.markWordPassed('КОТ');
  p.markSignRecognized('вода');
  p.markSignRecognized('вода');

  const again = createProgress(createStorage(ls), { today: () => day });
  assert.equal(again.name, 'Аня');
  assert.deepEqual(again.summary(), { letters: 1, words: 1, signs: 1, streak: 2 });
  assert.ok(again.isLetterPracticed('А'));
  assert.ok(again.isSignRecognized('вода'));
  assert.ok(!again.isSignRecognized('стакан'));
  assert.ok(again.isWordPassed('КОТ'));
});

test('progress: сброс стирает имя и прогресс, в том числе в хранилище', () => {
  const ls = fakeLocalStorage();
  const p = createProgress(createStorage(ls), { today: () => '2026-12-08' });
  p.setName('Аня');
  p.markLetterPracticed('А');
  p.markSignRecognized('вода');
  p.recordVisit('М', { recognized: false, practiced: false });
  p.reset();
  const again = createProgress(createStorage(ls), { today: () => '2026-12-08' });
  assert.equal(again.name, '');
  assert.deepEqual(again.summary(), { letters: 0, words: 0, signs: 0, streak: 0 });
  assert.deepEqual(again.repeatList(), []);
});

test('progress: «Повторить» — буквы, которые модель чаще не распознавала, по убыванию', () => {
  const p = createProgress(createStorage(null));
  p.recordVisit('А', { recognized: true, practiced: true });
  p.recordVisit('М', { recognized: false, practiced: true });
  p.recordVisit('М', { recognized: false, practiced: true });
  p.recordVisit('Т', { recognized: false, practiced: false });
  p.recordVisit('Б', { recognized: true, practiced: false });
  // К: один раз не распознана, один раз распознана — поровну, не в списке.
  p.recordVisit('К', { recognized: false, practiced: true });
  p.recordVisit('К', { recognized: true, practiced: true });
  // О: дважды не распознана, один раз распознана — в списке.
  p.recordVisit('О', { recognized: false, practiced: true });
  p.recordVisit('О', { recognized: false, practiced: true });
  p.recordVisit('О', { recognized: true, practiced: true });
  assert.deepEqual(
    p.repeatList().map((x) => x.letter),
    ['М', 'О', 'Т'],
  );
  assert.deepEqual(p.repeatList(1).map((x) => x.letter), ['М']);
});
