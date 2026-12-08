import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseMood, createMascot } from '../src/mascot.js';

test('baseMood: камера, рука, напоминания', () => {
  assert.equal(baseMood({ cameraOn: false, reminder: null }), 'idle');
  assert.equal(baseMood({ cameraOn: true, reminder: 'SHOW_HAND' }), 'sleep');
  assert.equal(baseMood({ cameraOn: true, reminder: 'MOVE_CLOSER' }), 'think');
  assert.equal(baseMood({ cameraOn: true, reminder: null }), 'watch');
});

test('mascot: праздник не перебивается базовым состоянием и потом возвращается', () => {
  let t = 0;
  const timers = [];
  const root = { dataset: {} };
  const bubble = { textContent: '' };
  const m = createMascot(root, bubble, { now: () => t, setTimer: (fn, ms) => timers.push({ fn, at: t + ms }) });

  m.setBase('watch', 'Смотрю!');
  assert.equal(root.dataset.mood, 'watch');
  m.celebrate('Новая наклейка: А!', 1000);
  assert.equal(root.dataset.mood, 'happy');
  t = 500;
  m.setBase('sleep', 'Покажи руку в кадр');
  assert.equal(bubble.textContent, 'Новая наклейка: А!');
  assert.ok(m.celebrating);
  t = 1100;
  timers.forEach((x) => x.fn());
  assert.equal(root.dataset.mood, 'sleep');
  assert.equal(bubble.textContent, 'Покажи руку в кадр');
});
