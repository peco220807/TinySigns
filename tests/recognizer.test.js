import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStubRecognizer } from '../src/recognizer-stub.js';
import { FORBIDDEN_LETTERS, HARD_LETTERS, STATIC_LETTERS, isValidWord } from '../src/letters.js';
import { createReminders, handSize, meanLuma } from '../src/reminders.js';

// Детерминированный «случайный» генератор.
function seq(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

const HAND = { landmarks: [Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }))] };
const NO_HAND = { landmarks: [] };

test('letters: 25 статических букв, запрещённые и сложные — отдельно', () => {
  assert.equal(STATIC_LETTERS.length, 25);
  assert.equal(FORBIDDEN_LETTERS.join(''), 'ДЁЗЙЦЩЪЬ');
  for (const l of FORBIDDEN_LETTERS) assert.ok(!STATIC_LETTERS.includes(l));
  for (const l of HARD_LETTERS) assert.ok(STATIC_LETTERS.includes(l));
  assert.ok(isValidWord('КОТ'));
  assert.ok(!isValidWord('ДОМ'));
  assert.ok(!isValidWord('кот'));
  assert.ok(!isValidWord(''));
});

test('заглушка: без руки — null', () => {
  const r = createStubRecognizer({ getTarget: () => 'А' });
  assert.equal(r.recognize(null), null);
  assert.equal(r.recognize(NO_HAND), null);
});

test('заглушка: сначала неуверенно и другая буква, потом целевая буква', () => {
  const r = createStubRecognizer({ getTarget: () => 'К', random: seq([0.5]) });
  const first = r.recognize(HAND);
  assert.notEqual(first.letter, 'К');
  assert.ok(first.confidence < 0.5);
  let last;
  for (let i = 0; i < 20; i++) last = r.recognize(HAND);
  assert.equal(last.letter, 'К');
  assert.ok(last.confidence >= 0.6);
  assert.ok(STATIC_LETTERS.includes(first.letter));
});

test('заглушка: у сложных букв уверенность ниже', () => {
  const conf = (target) => {
    const r = createStubRecognizer({ getTarget: () => target, random: seq([0.5]) });
    let last;
    for (let i = 0; i < 20; i++) last = r.recognize(HAND);
    return last.confidence;
  };
  assert.ok(conf('М') < conf('А'));
});

test('meanLuma и handSize', () => {
  assert.equal(meanLuma(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])), 127.5);
  assert.ok(Math.abs(handSize([{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.6 }]) - 0.4) < 1e-9);
});

const SETTINGS = { minHandSize: 0.2, maxMotion: 0.6, darkLuma: 50 };
const hand = (x0, size = 0.4) => [
  { x: x0, y: 0.3 },
  { x: x0 + size, y: 0.3 + size },
];

test('напоминания: свет, рука в кадре, расстояние', () => {
  const r = createReminders(SETTINGS);
  assert.equal(r.push({ landmarks: hand(0.2), brightness: 20 }, 0), 'ADD_LIGHT');
  assert.equal(r.push({ landmarks: null, brightness: 120 }, 100), 'SHOW_HAND');
  assert.equal(r.push({ landmarks: hand(0.2, 0.1), brightness: 120 }, 200), 'MOVE_CLOSER');
});

test('напоминания: неподвижная рука — нет напоминания, быстрая — «держите позу»', () => {
  const r = createReminders(SETTINGS);
  for (let t = 0; t <= 500; t += 33) assert.equal(r.push({ landmarks: hand(0.2) }, t), null);
  let code = null;
  for (let t = 533, x = 0.2; t <= 1000; t += 33, x += 0.05) code = r.push({ landmarks: hand(x) }, t);
  assert.equal(code, 'HOLD_STILL');
});
