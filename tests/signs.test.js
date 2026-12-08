import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSignRecorder } from '../src/sign-recorder.js';
import { signLabel, sortSigns } from '../src/signs.js';
import { demoBox, demoFrames, demoHead, tonyLayout, validateWordDemo } from '../src/sign-demo.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const model = read('../public/models/word-model.json');
const demo = validateWordDemo(read('../public/models/word-demo.json'));

const hand = (x, y) => ({ image: Array.from({ length: 21 }, () => [x, y, 0]), world: [] });

test('запись жеста: отсчёт 3-2-1, запись, готово — кадры отдаются один раз', () => {
  const rec = createSignRecorder({ countdownMs: 3000, recordMs: 4000 });
  assert.equal(rec.push({ hands: [] }, 0).state, 'idle');
  rec.start(1000);
  assert.deepEqual(rec.push({ hands: [hand(0.5, 0.5)] }, 1000), { state: 'countdown', secondsLeft: 3, progress: 0 });
  assert.equal(rec.push(null, 2500).secondsLeft, 2);
  assert.equal(rec.push(null, 3999).secondsLeft, 1);
  const r1 = rec.push({ hands: [hand(0.5, 0.5)] }, 4000);
  assert.equal(r1.state, 'recording');
  assert.equal(r1.progress, 0);
  rec.push({ hands: [] }, 6000);
  assert.equal(rec.push({ hands: [hand(0.4, 0.5)] }, 7999).state, 'recording');
  const done = rec.push({ hands: [hand(0.4, 0.5)] }, 8000);
  assert.equal(done.state, 'done');
  assert.equal(done.frames.length, 3, 'кадры отсчёта и кадр после конца не записываются');
  assert.equal(done.handFrames, 2);
  assert.equal(rec.state, 'idle');
  assert.equal(rec.push({ hands: [] }, 8100).state, 'idle');
});

test('запись жеста: отмена забывает кадры', () => {
  const rec = createSignRecorder({ countdownMs: 0, recordMs: 1000 });
  rec.start(0);
  rec.push({ hands: [hand(0.5, 0.5)] }, 10);
  rec.cancel();
  assert.equal(rec.state, 'idle');
  rec.start(100);
  rec.push({ hands: [] }, 110);
  assert.equal(rec.push(null, 1100).handFrames, 0);
});

test('названия жестов: у каждого слова модели есть название, «ё» и пробелы на месте', () => {
  assert.equal(signLabel('каждыйдень'), 'каждый день');
  assert.equal(signLabel('незнаю'), 'не знаю');
  assert.equal(signLabel('еще'), 'ещё');
  assert.equal(signLabel('вперед'), 'вперёд');
  assert.equal(signLabel('вода'), 'вода');
  for (const w of model.words) assert.ok(signLabel(w).length > 0, w);
  const sorted = sortSigns(model.words).map(signLabel);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => a.localeCompare(b, 'ru')));
});

test('анимация жестов: есть для каждого слова модели, только точки рук и рамка головы', () => {
  assert.deepEqual(Object.keys(demo.words).sort(), [...model.words].sort());
  for (const [w, e] of Object.entries(demo.words)) {
    assert.ok(e.frames.length > 5, w);
    assert.ok(e.frames.every((f) => f.hands.length <= 2), `${w}: не больше двух рук в кадре`);
    assert.ok(e.frames[0].hands.length && e.frames.at(-1).hands.length, `${w}: пустые кадры по краям убраны`);
    const xy = e.frames.flatMap((f) => f.hands.flatMap((h) => h.flatMap(([x, y]) => [x, y])));
    assert.ok(xy.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000), w);
    assert.equal(e.head.length, 4, `${w}: рамка головы`);
  }
  assert.match(demo.source.records, /видео не включены/);
});

test('анимация: пустые кадры по краям убираются, пропавшая на миг рука остаётся', () => {
  const two = { hands: [hand(0.2, 0.5), hand(0.8, 0.5)] };
  const one = { hands: [hand(0.2, 0.5)] };
  const frames = demoFrames([{ hands: [] }, two, one, two, { hands: [] }, two, { hands: [] }]);
  assert.equal(frames.length, 5);
  assert.deepEqual(frames.map((f) => f.hands.length), [2, 2, 2, 2, 2], 'короткий пропуск одной руки и обеих рук');
  assert.deepEqual(frames[0].hands[1][0], [800, 500, 0]);
  // Рука ушла насовсем — не дорисовывается.
  assert.deepEqual(demoFrames([two, one, one, one, one, one, one]).map((f) => f.hands.length), [2, 1, 1, 1, 1, 1, 1]);
});

test('анимация: дрожание сглаживается по соседним кадрам', () => {
  const f = (x) => ({ hands: [hand(x, 0.5)] });
  const out = demoFrames([f(0.5), f(0.53), f(0.5)]);
  assert.deepEqual(out[1].hands[0][0], [510, 500, 0], 'средняя точка — среднее трёх кадров');
});

test('анимация: голова — средняя рамка лица; Тони и лапки помещаются в рисунок', () => {
  assert.deepEqual(demoHead([{ face: { box: [0.4, 0.1, 0.2, 0.4] } }, { face: null }, { face: { box: [0.42, 0.1, 0.2, 0.4] } }]), [410, 100, 200, 400]);
  assert.equal(demoHead([{ hands: [] }]), null);
  const entry = { aspect: 2, head: [400, 100, 200, 400], frames: [{ hands: [hand(0.3, 0.9).image.map(([x, y]) => [x * 1000, y * 1000, 0])] }] };
  const L = tonyLayout(entry);
  assert.ok(Math.abs(L.head.cx - 1) < 1e-9 && Math.abs(L.head.cy - 0.3) < 1e-9);
  const box = demoBox(entry);
  assert.ok(box.y < L.head.cy - L.head.ry, 'уши помещаются');
  assert.ok(box.x < 0.6 && box.y + box.h > 0.9, 'лапка помещается');
});
