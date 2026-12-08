import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLetterRecognizer, handFeatures, predictProba, swapHandedness, validateModel } from '../src/letter-model.js';
import { STATIC_LETTERS } from '../src/letters.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const model = validateModel(read('../public/models/letter-model.json'));
const hands = read('./fixtures/woman_hands.json');
const { cases } = read('./fixtures/letter_model_cases.json');

test('модель: 25 статических букв и указание авторства Bukva', () => {
  assert.deepEqual([...model.letters].sort(), [...STATIC_LETTERS].sort());
  assert.match(model.attribution.dataset, /Bukva/);
  assert.match(model.attribution.license, /license/);
});

test('признаки в браузере совпадают с Python (experiments/model/features.py)', () => {
  for (const c of cases) {
    const x = handFeatures(hands, c.hand);
    assert.equal(x.length, c.features.length);
    x.forEach((v, j) => assert.ok(Math.abs(v - c.features[j]) < 1e-6, `рука ${c.hand}, признак ${j}: ${v} ≠ ${c.features[j]}`));
  }
});

test('вероятности в браузере совпадают с Python', () => {
  for (const c of cases) {
    const p = predictProba(model, handFeatures(hands, c.hand));
    p.forEach((v, j) => assert.ok(Math.abs(v - c.probabilities[j]) < 1e-6, `рука ${c.hand}, буква ${model.letters[j]}`));
    assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
});

test('распознавание: без руки — null, с рукой — буква и уверенность, сглаживание', () => {
  const r = createLetterRecognizer(model, { smoothingFrames: 3 });
  assert.equal(r.recognize(null), null);
  const one = { worldLandmarks: [hands.worldLandmarks[0]], handedness: [hands.handedness[0]] };
  const out = r.recognize(one);
  assert.ok(model.letters.includes(out.letter));
  const best = Math.max(...predictProba(model, handFeatures(hands, 0)));
  assert.ok(Math.abs(out.confidence - best) < 1e-9);
  assert.deepEqual(r.recognize(one), out); // тот же кадр — тот же ответ
});

test('распознавание: три самые вероятные буквы и метка руки', () => {
  const r = createLetterRecognizer(model, { smoothingFrames: 1 });
  const one = { worldLandmarks: [hands.worldLandmarks[0]], handedness: [hands.handedness[0]] };
  const out = r.recognize(one);
  assert.equal(out.top.length, 3);
  assert.equal(out.top[0].letter, out.letter);
  assert.ok(out.top[0].p >= out.top[1].p && out.top[1].p >= out.top[2].p);
  assert.equal(out.label, hands.handedness[0][0].categoryName);
});

test('отладка: перестановка меток рук меняет метку и признаки', () => {
  const one = { worldLandmarks: [hands.worldLandmarks[0]], handedness: [hands.handedness[0]] };
  const swapped = swapHandedness(one);
  assert.notEqual(swapped.handedness[0][0].categoryName, one.handedness[0][0].categoryName);
  assert.equal(one.handedness[0][0].categoryName, hands.handedness[0][0].categoryName); // исходник не меняется
  assert.notEqual(handFeatures(swapped)[0], handFeatures(one)[0]); // x первой точки после запястья отражён
  const r = createLetterRecognizer(model, { smoothingFrames: 1 });
  r.swapHands = true;
  assert.equal(r.recognize(one).label, swapped.handedness[0][0].categoryName);
});

test('validateModel: отвергает файл другого формата', () => {
  assert.throws(() => validateModel({ format: 'x' }));
});
