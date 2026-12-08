// Модель жестов слов: образцы из samples/words и честная проверка.
//
// Запуск из корня репозитория (после извлечения точек):
//   node --experimental-websocket experiments/extract/extract_landmarks.mjs samples-words
//   node experiments/words/build_word_model.mjs
//
// 1. Проверка «на другом дубле»: образцы — все дубли, кроме одного, запросы —
//    оставшийся дубль каждого слова. Так по очереди для каждого номера дубля.
//    Отдельно — те же запросы в зеркальном виде (другая рука / зеркальная камера).
// 2. Порог «модель не узнала жест» и «температура» уверенности — по этой проверке.
// 3. Итоговый файл public/models/word-model.json — образцы из всех дублей.
//
// 4. Анимация «Посмотреть жест» (Тони показывает жест) —
//    public/models/word-demo.json: точки рук первого дубля каждого слова и
//    средняя рамка головы (без видео и лица).
//
// Результат проверки: experiments/results/words_metrics.md.
// Это проверка на том же человеке и той же камере: на других людях модель
// не проверялась, точность для них будет ниже.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_WEIGHTS,
  classifySequence,
  mirrorSequence,
  sequenceFeatures,
  validateWordModel,
} from '../../src/word-model.js';
import { localDay } from '../../src/progress.js';
import { demoFrames, demoHead, validateWordDemo } from '../../src/sign-demo.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IN = path.join(ROOT, 'experiments/output/landmarks_samples-words.jsonl');
const OUT_MODEL = path.join(ROOT, 'public/models/word-model.json');
const OUT_METRICS = path.join(ROOT, 'experiments/results/words_metrics.md');
const OUT_DEMO = path.join(ROOT, 'public/models/word-demo.json');
const DEMO_TAKE = 1; // какой дубль показывать в анимации
const DEMO_FPS = 15; // как при извлечении (extract_landmarks.mjs, samples-words)

// Запас порога «не узнала»: во столько раз дальше самого далёкого верного
// ответа в проверке. Температура уверенности — доля медианы верных расстояний.
const MAX_DISTANCE_MARGIN = 1.5;
const TEMPERATURE_SHARE = 0.25;

function loadRecords() {
  const latest = new Map();
  for (const line of readFileSync(IN, 'utf8').trim().split('\n')) {
    const r = JSON.parse(line);
    if (!r.error) latest.set(r.id, r);
  }
  return [...latest.values()].map((r) => ({
    id: r.id,
    word: r.label,
    take: r.take,
    demo: {
      aspect: Math.round((r.width / r.height) * 1e4) / 1e4,
      head: demoHead(r.frames),
      frames: demoFrames(r.frames),
    },
    seq: sequenceFeatures(r.frames.map((f) => ({ ...f, width: r.width, height: r.height }))),
  }));
}

// 1 слово, 2 слова, 5 слов.
function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  const form = m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  return `${n} ${form}`;
}

const round = (v) => Math.round(v * 1e4) / 1e4;

function modelFrom(records, params) {
  const words = [...new Set(records.map((r) => r.word))].sort((a, b) => a.localeCompare(b, 'ru'));
  return {
    format: 'tinysigns-word-dtw/1',
    words,
    params,
    templates: records.map((r) => ({ word: r.word, take: r.take, frames: r.seq })),
  };
}

// Проверка на другом дубле: [{ id, word, answer, distance, correctDistance }].
function crossTake(records, params, { mirror = false } = {}) {
  const takes = [...new Set(records.map((r) => r.take))].sort();
  const out = [];
  for (const take of takes) {
    const model = modelFrom(records.filter((r) => r.take !== take), params);
    for (const q of records.filter((r) => r.take === take)) {
      const seq = mirror ? mirrorSequence(q.seq) : q.seq;
      const res = classifySequence(model, seq);
      out.push({ id: q.id, word: q.word, answer: res.top[0].word, distance: res.top[0].distance, top: res.top, res });
    }
  }
  return out;
}

const records = loadRecords();
const words = [...new Set(records.map((r) => r.word))];
console.log(`Записей: ${records.length}, слов: ${words.length}, кадров в образце: ${Math.min(...records.map((r) => r.seq.length))}–${Math.max(...records.map((r) => r.seq.length))}`);

// Калибровка: без порога (maxDistance = ∞), температура 1.
const raw = crossTake(records, { temperature: 1, maxDistance: Infinity });
const correct = raw.filter((r) => r.answer === r.word);
const sortedCorrect = correct.map((r) => r.distance).sort((a, b) => a - b);
const median = sortedCorrect[Math.floor(sortedCorrect.length / 2)] ?? 1;
const params = {
  temperature: round(median * TEMPERATURE_SHARE),
  maxDistance: round(Math.max(...sortedCorrect, median) * MAX_DISTANCE_MARGIN),
  weights: DEFAULT_WEIGHTS,
};

const plain = crossTake(records, params);
const mirrored = crossTake(records, params, { mirror: true });
const acc = (rows) => rows.filter((r) => r.res.word === r.word).length;
const top3 = (rows) => rows.filter((r) => r.top.some((t) => t.word === r.word)).length;
const rejected = (rows) => rows.filter((r) => r.res.word === null).length;

const lines = [];
const log = (s = '') => {
  console.log(s);
  lines.push(s);
};
log('# Модель жестов слов: проверка на другом дубле');
log();
log('Создано скриптом `experiments/words/build_word_model.mjs`.');
log();
log(`- Данные: \`samples/words\`, ${plural(words.length, 'слово', 'слова', 'слов')} × 2 дубля = ${plural(records.length, 'запись', 'записи', 'записей')}. Показывает разработчик проекта, один человек, одна камера. Записи одобрены носителем РЖЯ устно 2026-12-09.`);
log('- Метод: сравнение с образцами (DTW) по точкам двух рук MediaPipe: положение запястья относительно начала жеста, направление ладони в кадре, сгибание пальцев. Метки «левая / правая» не используются; каждый жест сравнивается и в зеркальном виде.');
log('- Проверка: образцы — один дубль каждого слова, запросы — другой дубль, и наоборот.');
log('- **Ограничение:** проверка на том же человеке и той же камере. На других людях, в частности на детях, модель не проверялась, точность для них будет ниже.');
log();
log('| Запросы | Узнано верно | Верное слово в тройке | «Модель не узнала» |');
log('| --- | --- | --- | --- |');
log(`| как записаны | ${acc(plain)} из ${plain.length} | ${top3(plain)} из ${plain.length} | ${rejected(plain)} |`);
log(`| в зеркальном виде | ${acc(mirrored)} из ${mirrored.length} | ${top3(mirrored)} из ${mirrored.length} | ${rejected(mirrored)} |`);
log();
log(`Параметры: порог «не узнала» — расстояние ${params.maxDistance}, температура уверенности — ${params.temperature}.`);
log();
log('## Ошибки (запросы как записаны)');
log();
const errors = plain.filter((r) => r.res.word !== r.word);
if (!errors.length) log('Нет.');
else {
  log('| Запись | Ответ модели | Тройка |');
  log('| --- | --- | --- |');
  for (const r of errors) {
    log(`| ${r.id} | ${r.res.word ?? '«не узнала»'} | ${r.top.map((t) => `${t.word} ${t.distance.toFixed(2)}`).join(', ')} |`);
  }
}

writeFileSync(OUT_METRICS, lines.join('\n') + '\n');

const model = modelFrom(records, params);
model.templates = model.templates.map((t) => ({ ...t, frames: t.frames.map((x) => [...x].map(round)) }));
const file = {
  format: model.format,
  created: localDay(),
  words: model.words,
  params: model.params,
  source: {
    records: 'samples/words: по 2 дубля на слово, показывает разработчик проекта (один человек); видео не включены',
    approval: 'носитель РЖЯ, устно, 2026-12-09',
    evaluation: 'experiments/results/words_metrics.md (тот же человек, другой дубль)',
  },
  templates: model.templates,
};
validateWordModel(file);
writeFileSync(OUT_MODEL, JSON.stringify(file));
console.log(`\nМодель: ${OUT_MODEL} (${(JSON.stringify(file).length / 1024).toFixed(0)} КБ)`);
console.log(`Проверка: ${OUT_METRICS}`);

const demo = {
  format: 'tinysigns-word-demo/2',
  created: localDay(),
  fps: DEMO_FPS,
  source: file.source,
  words: Object.fromEntries(records.filter((r) => r.take === DEMO_TAKE).map((r) => [r.word, r.demo])),
};
validateWordDemo(demo);
writeFileSync(OUT_DEMO, JSON.stringify(demo));
console.log(`Анимация: ${OUT_DEMO} (${(JSON.stringify(demo).length / 1024).toFixed(0)} КБ, слов: ${Object.keys(demo.words).length})`);
