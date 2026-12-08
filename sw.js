// Service worker: TinySigns работает без интернета после первого открытия.
// Только файлы приложения из APP_FILES и только с того же адреса.
// Видео с камеры сюда не попадает: оно не загружается и не отправляется.
// Записи (samples/, data/), эксперименты и видео-эталоны не кэшируются.
//
// Стратегия:
//   - MediaPipe (public/vendor/mediapipe/, ~23 МБ) — сначала из кэша:
//     версия зафиксирована, перекачивать её незачем;
//   - остальные файлы — сначала из сети (если сервер отвечает за
//     NETWORK_TIMEOUT_MS), копия в кэше обновляется; без сети — из кэша.
//     Поэтому при разработке изменения видны сразу, без смены версии.
//
// Меняйте VERSION, когда меняется список файлов или MediaPipe.
// MODEL_SHA256 — начало SHA-256 файла модели букв: тест tests/pwa.test.js
// падает, если модель обновили, а это значение — нет. От него зависит имя
// кэша, поэтому новая модель попадает в кэш вместе с новой версией.

const VERSION = 'v5';
const MODEL_SHA256 = '47538320e0ff';
const CACHE = `tinysigns-${VERSION}-${MODEL_SHA256}`;
const NETWORK_TIMEOUT_MS = 3000;

const APP_FILES = [
  './',
  'index.html',
  'lesson.html',
  'manifest.webmanifest',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/apple-touch-icon.png',
  'public/models/letter-model.json',
  'public/models/word-demo.json',
  'public/models/word-model.json',
  'public/vendor/mediapipe/vision_bundle.js',
  'public/vendor/mediapipe/wasm/vision_wasm_internal.js',
  'public/vendor/mediapipe/wasm/vision_wasm_internal.wasm',
  'public/vendor/mediapipe/models/hand_landmarker.task',
  'src/camera-session.js',
  'src/camera.js',
  'src/check.js',
  'src/confetti.js',
  'src/config.js',
  'src/debug.js',
  'src/feedback.js',
  'src/geometry.js',
  'src/hands.js',
  'src/handshape.js',
  'src/home.js',
  'src/i18n.js',
  'src/lesson-ui.js',
  'src/lesson.js',
  'src/letter-model.js',
  'src/letters.js',
  'src/main.js',
  'src/mascot.js',
  'src/progress.js',
  'src/pwa.js',
  'src/recognizer-stub.js',
  'src/reminders.js',
  'src/shapes.js',
  'src/sign-demo.js',
  'src/sign-recorder.js',
  'src/signs-tab.js',
  'src/signs.js',
  'src/stable.js',
  'src/storage.js',
  'src/styles.css',
  'src/texts.js',
  'src/texts-kk.js',
  'src/word-model.js',
  'src/words.js',
];

const SCOPE = new URL('./', self.location).href;
const APP_URLS = new Set(APP_FILES.map((f) => new URL(f, SCOPE).href));
const VENDOR = new URL('public/vendor/mediapipe/', SCOPE).href;

self.addEventListener('install', (event) => {
  // Новая версия ждёт, пока пользователь нажмёт «Обновить» (src/pwa.js),
  // чтобы не перезагружать страницу посреди занятия.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([...APP_URLS])));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tinysigns-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Адрес без параметров (?debug, ?stub) и без #: так он записан в кэше.
function appUrl(request) {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  return url.href;
}

async function fromCache(url) {
  const cache = await caches.open(CACHE);
  return cache.match(url);
}

async function cacheFirst(url, request) {
  return (await fromCache(url)) ?? fetch(request);
}

async function networkFirst(url, request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS)),
    ]);
    if (response.ok) await cache.put(url, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(url);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Только GET своих файлов; запросы с Range (видео) — мимо кэша.
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = appUrl(request);
  if (!APP_URLS.has(url)) return;
  event.respondWith(url.startsWith(VENDOR) ? cacheFirst(url, request) : networkFirst(url, request));
});
