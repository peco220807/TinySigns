import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedbackText } from '../src/feedback.js';

test('подсказка для каждого кода не пустая', () => {
  for (const result of [
    { code: 'HAND_NOT_VISIBLE' },
    { code: 'HAND_VISIBLE' },
    { code: 'PALM_TURNED', target: 'toward_camera' },
    { code: 'PALM_TURNED', target: 'away_from_camera' },
    { code: 'PALM_TURNED', target: 'side' },
    { code: 'FINGER_NOT_STRAIGHT', finger: 'index' },
    { code: 'FINGER_NOT_BENT', finger: 'pinky' },
    { code: 'OK' },
  ]) {
    assert.ok(feedbackText(result), JSON.stringify(result));
  }
});

test('подсказка называет палец', () => {
  assert.equal(feedbackText({ code: 'FINGER_NOT_STRAIGHT', finger: 'index' }), 'Выпрямите указательный палец.');
  assert.equal(feedbackText({ code: 'FINGER_NOT_BENT', finger: 'middle' }), 'Согните средний палец.');
  assert.equal(feedbackText({ code: 'FINGER_NOT_BENT', finger: 'pinky' }), 'Согните мизинец.');
});
