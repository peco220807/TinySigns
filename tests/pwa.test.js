import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { PWA_TEXTS } from '../src/texts.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const sw = read('sw.js');

// Список APP_FILES из sw.js (обычный скрипт service worker, не модуль).
const appFiles = new Function(`return ${sw.match(/const APP_FILES = (\[[\s\S]*?\]);/)[1]}`)();
const files = (dir) => readdirSync(new URL(dir, root)).map((f) => `${dir}${f}`);

test('PWA: каждый файл из кэша существует', () => {
  for (const f of appFiles) {
    if (f === './') continue;
    assert.ok(existsSync(new URL(f, root)), `нет файла ${f}`);
  }
});

test('PWA: в кэше все модули приложения, MediaPipe, модель и иконки', () => {
  const expected = [
    'index.html',
    'lesson.html',
    'manifest.webmanifest',
    ...files('src/'),
    ...files('public/icons/'),
    ...files('public/models/'),
    'public/vendor/mediapipe/vision_bundle.js',
    ...files('public/vendor/mediapipe/wasm/'),
    ...files('public/vendor/mediapipe/models/'),
  ];
  for (const f of expected) assert.ok(appFiles.includes(f), `${f} не попадёт в офлайн: добавьте в APP_FILES в sw.js`);
});

test('PWA: записи, данные, эксперименты и видео не кэшируются', () => {
  for (const f of appFiles) {
    assert.ok(!/^(samples|data|experiments|tests)\//.test(f), `лишний файл в кэше: ${f}`);
    assert.ok(!/\.(mp4|webm|mov|avi|mkv)$/i.test(f), `видео в кэше: ${f}`);
  }
});

test('PWA: версия кэша меняется вместе с моделью букв', () => {
  const model = readFileSync(new URL('public/models/letter-model.json', root), 'utf8').replace(/\r\n/g, '\n');
  const sha = createHash('sha256').update(model).digest('hex').slice(0, 12);
  const inSw = sw.match(/const MODEL_SHA256 = '([0-9a-f]+)'/)?.[1];
  assert.equal(inSw, sha, 'модель изменилась: обновите MODEL_SHA256 в sw.js');
  assert.match(sw, /const CACHE = `tinysigns-\$\{VERSION\}-\$\{MODEL_SHA256\}`/);
});

test('PWA: манифест, иконки и подключение на обеих страницах', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const icon of manifest.icons) assert.ok(existsSync(new URL(icon.src, root)), `нет иконки ${icon.src}`);
  for (const page of ['index.html', 'lesson.html']) {
    assert.match(read(page), /<link rel="manifest" href="manifest\.webmanifest">/, page);
  }
});

test('PWA: тексты без оценок правильности и описаний формы руки', () => {
  const banned = /правильн|верно|неверн|ошиб|молодец|отлично|успех|получилось|пал(ец|ьц)|ладон|кулак/i;
  for (const s of Object.values(PWA_TEXTS)) assert.ok(!banned.test(s), s);
});
