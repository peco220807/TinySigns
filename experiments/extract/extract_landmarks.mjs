// Извлечение точек руки из видео через headless Chrome и MediaPipe приложения.
// Без npm-зависимостей: встроенные модули Node, Chrome управляется по CDP.
//
// Запуск из корня репозитория (Node 22+; в Node 20 добавьте --experimental-websocket):
//   node experiments/extract/extract_landmarks.mjs bukva         # data/external/bukva
//   node experiments/extract/extract_landmarks.mjs bukva-crops   # второй проход: видео без руки
//   node experiments/extract/extract_landmarks.mjs samples-test  # samples/test
//   node experiments/extract/extract_landmarks.mjs samples-words # samples/words (жесты слов)
// Параметры: --limit N (первые N видео), --chrome <путь к chrome.exe>.
//
// Результат: experiments/output/landmarks_<источник>.jsonl, одна строка на видео.
// Повторный запуск продолжает с места остановки. Видео никуда не отправляются:
// сервер слушает только 127.0.0.1, Chrome работает локально.

import { spawn } from 'node:child_process';
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = path.join(ROOT, 'experiments/output');
const DYNAMIC = new Set('ДЁЗЙЦЩЪЬ');
const LETTERS = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
const STATIC = new Set([...LETTERS].filter((c) => !DYNAMIC.has(c)));

// Кадры: у Bukva видео обрезаны по жесту — берём середину клипа;
// записи разработчика не обрезаны — берём середину записи шире от краёв.
const SOURCES = {
  bukva: { frames: 8, from: 0.15, to: 0.85, list: listBukva },
  // Второй проход: только видео, где в первом проходе рука не найдена ни в
  // одном кадре; ищем её во фрагментах кадра.
  'bukva-crops': { frames: 8, from: 0.15, to: 0.85, crops: true, list: listBukvaNoHand },
  'samples-test': { frames: 30, from: 0.02, to: 0.98, list: listSamplesTest },
  // Жесты слов — движение: все кадры с частотой 15 в секунду, обе руки.
  // и положение головы — для анимации «Тони показывает жест».
  'samples-words': { fps: 15, from: 0, to: 1, hands: 2, face: true, list: listSamplesWords },
};

function listBukva() {
  const dir = path.join(ROOT, 'data/external/bukva');
  const tsv = readFileSync(path.join(dir, 'annotations.tsv'), 'utf8').trim().split('\n');
  const head = tsv[0].split('\t');
  const col = (name) => head.indexOf(name);
  return tsv
    .slice(1)
    .map((line) => line.split('\t'))
    .filter((f) => STATIC.has(f[col('text')]))
    .map((f) => ({
      id: f[col('attachment_id')],
      label: f[col('text')],
      user: f[col('user_id')],
      split: f[col('train')] === 'True' ? 'train' : 'test',
      file: `data/external/bukva/trimmed/${f[col('attachment_id')]}.mp4`,
    }))
    .filter((v) => existsSync(path.join(ROOT, v.file)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function listBukvaNoHand() {
  const first = path.join(OUT_DIR, 'landmarks_bukva.jsonl');
  // Последняя запись для каждого видео (повторы после ошибок чтения).
  const latest = new Map();
  for (const line of readFileSync(first, 'utf8').trim().split('\n')) {
    const r = JSON.parse(line);
    if (!latest.has(r.id) || !r.error) latest.set(r.id, r);
  }
  const noHand = new Set(
    [...latest.values()].filter((r) => !r.error && r.frames.every((f) => !f.hand)).map((r) => r.id),
  );
  return listBukva().filter((v) => noHand.has(v.id));
}

function listSamplesTest() {
  // Имена файлов: <буква>_<номер>.mp4, например А_01.mp4. Один человек.
  return readdirSync(path.join(ROOT, 'samples/test'))
    .filter((f) => f.endsWith('.mp4') && STATIC.has(f[0]))
    .sort()
    .map((f) => ({
      id: f.replace(/\.mp4$/, ''),
      label: f[0],
      user: 'developer',
      split: 'samples-test',
      file: `samples/test/${f}`,
    }));
}

function listSamplesWords() {
  // Имена файлов: <слово>_<дубль>.mp4, например вода_1.mp4. Один человек.
  return readdirSync(path.join(ROOT, 'samples/words'))
    .filter((f) => /^[а-яё]+_\d+\.mp4$/.test(f))
    .sort()
    .map((f) => {
      const [, word, take] = f.match(/^([а-яё]+)_(\d+)\.mp4$/);
      return { id: f.replace(/\.mp4$/, ''), label: word, take: Number(take), user: 'developer', split: 'samples-words', file: `samples/words/${f}` };
    });
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : process.argv[i + 1];
}

function findChrome() {
  const candidates = [
    arg('--chrome'),
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Не найден Google Chrome. Укажите путь: --chrome <путь>');
  return found;
}

function freePort() {
  return new Promise((resolve) => {
    const srv = createServer().listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Локальный статический сервер с поддержкой HTTP Range. Chrome читает видео
// частями: у MP4 с оглавлением (moov) в конце файла без Range чтение больших
// файлов обрывается («FFmpegDemuxer: data source error»). Слушает только 127.0.0.1.
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.mp4': 'video/mp4',
};

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = path.resolve(ROOT, '.' + urlPath);
      if (!file.startsWith(ROOT + path.sep)) {
        res.writeHead(403).end();
        return;
      }
      const { size } = await stat(file);
      const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (range) {
        let start = range[1] === '' ? size - Number(range[2]) : Number(range[1]);
        let end = range[1] !== '' && range[2] !== '' ? Number(range[2]) : size - 1;
        start = Math.max(0, start);
        end = Math.min(end, size - 1);
        if (start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
          return;
        }
        res.writeHead(206, {
          'Content-Type': type,
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
        });
        createReadStream(file, { start, end }).pipe(res);
      } else {
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
        createReadStream(file).pipe(res);
      }
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Наибольшее время на одно видео (поиск во фрагментах — самый долгий случай).
const VIDEO_TIMEOUT_MS = 60000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp(port) {
  let target;
  for (let i = 0; i < 80 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {}
    if (!target) await sleep(250);
  }
  if (!target) throw new Error('Chrome не ответил по CDP');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const i = ++id;
      pending.set(i, resolve);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) {
      throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
    }
    return r.result?.result?.value;
  };
  return { ws, send, evaluate };
}

async function main() {
  if (typeof WebSocket === 'undefined') {
    throw new Error('Нужен Node 22+ или флаг: node --experimental-websocket ...');
  }
  const sourceName = process.argv[2];
  const source = SOURCES[sourceName];
  if (!source) throw new Error(`Источник: ${Object.keys(SOURCES).join(' | ')}`);

  let videos = source.list();
  const limit = Number(arg('--limit', 0));
  if (limit) videos = videos.slice(0, limit);

  mkdirSync(OUT_DIR, { recursive: true });
  const outFile = path.join(OUT_DIR, `landmarks_${sourceName}.jsonl`);
  // Видео с ошибкой чтения при повторном запуске пробуем снова; при загрузке
  // берётся последняя запись без ошибки (см. experiments/model/features.py).
  const done = new Set(
    existsSync(outFile)
      ? readFileSync(outFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
          .filter((r) => !r.error).map((r) => r.id)
      : [],
  );
  const todo = videos.filter((v) => !done.has(v.id));
  console.log(`Видео: ${videos.length}; уже обработано: ${videos.length - todo.length}; осталось: ${todo.length}`);
  if (!todo.length) return;

  const server = await startServer();
  const httpPort = server.address().port;
  const cdpPort = await freePort();
  // Отдельный профиль Chrome на источник: можно запускать проходы параллельно.
  const profile = path.join(OUT_DIR, `.chrome-profile-${sourceName}`);
  const chrome = spawn(
    findChrome(),
    ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`,
     '--no-first-run', '--mute-audio', 'about:blank'],
    { stdio: 'ignore' },
  );

  try {
    const { ws, send, evaluate } = await connectCdp(cdpPort);
    await send('Page.enable');
    // Загрузка служебной страницы с моделью. Повторяется, если вкладка зависла.
    const loadPage = async () => {
      await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/experiments/extract/extract.html` });
      for (let i = 0; i < 120 && !(await evaluate('window.extractorReady === true').catch(() => false)); i++) {
        await sleep(500);
      }
      if (!(await evaluate('window.extractorReady === true'))) throw new Error('Модель не загрузилась');
    };
    await loadPage();

    const opts = JSON.stringify({
      frames: source.frames, from: source.from, to: source.to, crops: !!source.crops,
      fps: source.fps ?? 0, hands: source.hands ?? 1, face: !!source.face,
    });
    const started = Date.now();
    let noHand = 0;
    for (const [k, v] of todo.entries()) {
      const url = `/${v.file.split('/').map(encodeURIComponent).join('/')}`;
      let record;
      let timer;
      try {
        // Если вкладка не ответила (зависла или упала), видео записывается
        // с ошибкой, а страница с моделью загружается заново.
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout: страница не ответила')), VIDEO_TIMEOUT_MS);
        });
        const r = await Promise.race([evaluate(`window.extractVideo(${JSON.stringify(url)}, ${opts})`), timeout]);
        record = { ...v, source: sourceName, ...r };
        if (r.frames.every((f) => !f.hand && !f.hands?.length)) noHand += 1;
      } catch (err) {
        record = { ...v, source: sourceName, error: String(err.message ?? err) };
      } finally {
        clearTimeout(timer);
      }
      appendFileSync(outFile, JSON.stringify(record) + '\n');
      // Вкладка не отвечает (например, после спящего режима компьютера):
      // выходим с кодом 3, Chrome закрывается; повторный запуск продолжит
      // с этого места (см. «Как запустить» в experiments/README.md).
      if (record.error?.startsWith('timeout: страница')) {
        console.log(`Вкладка не ответила на ${v.id}; перезапустите скрипт.`);
        process.exitCode = 3;
        break;
      }
      if ((k + 1) % 50 === 0 || k + 1 === todo.length) {
        const rate = (k + 1) / ((Date.now() - started) / 1000);
        console.log(`  ${k + 1}/${todo.length}  ${rate.toFixed(1)} видео/с  без руки во всех кадрах: ${noHand}`);
      }
    }
    ws.close();
  } finally {
    chrome.kill();
    server.close();
  }
  console.log(`Готово: ${outFile}`);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
