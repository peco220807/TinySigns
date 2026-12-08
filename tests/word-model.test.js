import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FRAME_SIZE,
  GAP_FRAMES,
  classifySequence,
  dtwDistance,
  frameFromResult,
  mirrorSequence,
  sequenceFeatures,
  validateWordModel,
} from '../src/word-model.js';

const model = validateWordModel(
  JSON.parse(readFileSync(new URL('../public/models/word-model.json', import.meta.url), 'utf8')),
);

// Синтетическая рука: 21 точка, запястье в (x, y), ладонь вверх.
function hand(x, y) {
  const image = Array.from({ length: 21 }, (_, i) => [x, y - 0.01 * i, 0]);
  const world = Array.from({ length: 21 }, (_, i) => [0, -0.01 * i, 0]);
  return { image, world };
}
const frame = (...hands) => ({ width: 100, height: 100, hands });

test('модель слов: формат, 21 слово, по два образца, указан источник', () => {
  assert.equal(model.words.length, 21);
  for (const w of model.words) assert.equal(model.templates.filter((t) => t.word === w).length, 2, w);
  assert.ok(model.templates.every((t) => t.frames.every((x) => x.length === FRAME_SIZE)));
  const raw = JSON.parse(readFileSync(new URL('../public/models/word-model.json', import.meta.url), 'utf8'));
  assert.match(raw.source.approval, /носитель РЖЯ/);
  assert.match(raw.source.records, /видео не включены/);
});

test('модель слов: образец узнаётся как своё слово, в том числе в зеркальном виде', () => {
  for (const t of model.templates) {
    const r = classifySequence(model, t.frames);
    assert.equal(r.word, t.word);
    assert.ok(r.distance < 1e-9);
    assert.equal(classifySequence(model, mirrorSequence(t.frames)).word, t.word, `зеркальный ${t.word}`);
  }
});

test('DTW: тот же жест медленнее — расстояние 0; открытый режим находит жест внутри записи', () => {
  const t = model.templates[0].frames;
  const slow = t.flatMap((x) => [x, x]);
  assert.ok(dtwDistance(slow, t) < 1e-9);
  const idle = Array.from({ length: 10 }, () => new Float64Array(FRAME_SIZE).fill(3));
  assert.ok(dtwDistance([...idle, ...t, ...idle], t, { open: true }) < 1e-9);
  assert.ok(dtwDistance([...idle, ...t, ...idle], t) > 0);
});

test('признаки: пустые кадры по краям убираются, короткий пропуск руки заполняется', () => {
  const frames = [
    frame(),
    frame(hand(0.3, 0.5)),
    ...Array.from({ length: GAP_FRAMES }, () => frame()),
    frame(hand(0.32, 0.5)),
    frame(),
  ];
  const seq = sequenceFeatures(frames);
  assert.equal(seq.length, GAP_FRAMES + 2);
  assert.ok(seq.every((x) => x[0] > 0), 'рука в месте A во всех кадрах');
  assert.ok(seq.every((x) => x[10] === 0), 'места B нет');
});

test('признаки: две руки раскладываются по положению, а не по меткам MediaPipe', () => {
  const a = sequenceFeatures([frame(hand(0.2, 0.5), hand(0.8, 0.5)), frame(hand(0.81, 0.5), hand(0.21, 0.5))]);
  // Во втором кадре руки пришли в другом порядке, но остались на своих местах.
  assert.ok(a[0][1] < 0 && a[1][1] < 0, 'место A — левая в кадре рука');
  assert.ok(a[0][11] > 0 && a[1][11] > 0, 'место B — правая в кадре рука');
});

test('ответ: непохожий жест — «модель не узнала» (word: null)', () => {
  const far = Array.from({ length: 20 }, () => new Float64Array(FRAME_SIZE).fill(5));
  const r = classifySequence(model, far);
  assert.equal(r.word, null);
  assert.equal(r.top.length, 3);
});

test('кадр с камеры: ответ MediaPipe переводится в формат извлечения', () => {
  const p = { x: 0.1, y: 0.2, z: 0.3 };
  const f = frameFromResult({ landmarks: [[p]], worldLandmarks: [[p]] }, 640, 480);
  assert.deepEqual(f, { width: 640, height: 480, hands: [{ image: [[0.1, 0.2, 0.3]], world: [[0.1, 0.2, 0.3]] }] });
  assert.deepEqual(frameFromResult(null, 640, 480).hands, []);
});

test('validateWordModel: отвергает файл другого формата', () => {
  assert.throws(() => validateWordModel({ format: 'x' }));
});
