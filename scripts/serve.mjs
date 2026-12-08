// Локальный сервер для разработки. Только встроенные модули Node, без зависимостей.
// Запуск: node scripts/serve.mjs [порт] [--host]
// По умолчанию слушает только 127.0.0.1: камера и service worker в браузере
// работают на localhost без HTTPS. С --host сервер доступен из локальной сети,
// но на другом устройстве камера и работа без интернета требуют HTTPS,
// поэтому с планшета по такому адресу проверить приложение не получится.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PORT = Number(args.find((a) => /^\d+$/.test(a))) || 8000;
const HOST = args.includes('--host') ? '0.0.0.0' : '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
};

http
  .createServer(async (req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (urlPath.endsWith('/')) urlPath += 'index.html';

    // Не выпускаем запросы за пределы папки проекта.
    const file = path.resolve(ROOT, '.' + urlPath);
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
      res.writeHead(403).end();
      return;
    }

    try {
      const data = await readFile(file);
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        // sw.js — никогда из HTTP-кэша, чтобы новая версия доходила сразу.
        'Cache-Control': path.basename(file) === 'sw.js' ? 'no-store' : 'no-cache',
      });
      res.end(data);
    } catch {
      res.writeHead(404).end('Not found');
    }
  })
  .listen(PORT, HOST, () => {
    console.log(`TinySigns: http://localhost:${PORT}`);
    if (HOST !== '127.0.0.1') console.log('Сервер доступен из локальной сети (без HTTPS камера там не работает).');
  });
