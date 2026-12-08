// Работа без интернета (service worker sw.js) и установка приложения.
// Без DOM-зависимостей от конкретной страницы: все элементы необязательны.
// Service worker работает только в защищённом контексте: на localhost или
// по HTTPS. В остальных случаях страница работает как раньше, с сетью.

import { PWA_TEXTS as T } from './texts.js';

const ROOT = new URL('../', import.meta.url);
const READY_VISIBLE_MS = 5000;

// key — ключ PWA_TEXTS или '' (скрыть). Ключ запоминается в элементе,
// чтобы после смены языка перевести уже показанный текст (refreshPwaTexts).
const shown = new Set();

function show(el, key) {
  if (!el) return;
  el.dataset.pwaText = key;
  el.textContent = key ? T[key] : '';
  el.hidden = !key;
  shown.add(el);
}

export function refreshPwaTexts() {
  for (const el of shown) {
    const key = el.dataset.pwaText;
    if (key) el.textContent = T[key];
  }
}

// statusEl     — строка «Готовим…» / «Можно заниматься без интернета»;
// update       — { bar, text, button } — «Есть обновление · Обновить»;
// install      — { button, hint } — кнопка «Установить» и пояснение.
export function initPwa({ statusEl = null, update = null, install = null } = {}) {
  initInstall(install);
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  const firstInstall = !navigator.serviceWorker.controller;
  let reloading = false;

  function showUpdate(worker) {
    if (!update?.bar) return;
    show(update.text, 'update');
    show(update.button, 'updateButton');
    update.bar.hidden = false;
    update.button.onclick = () => {
      reloading = true;
      worker.postMessage('SKIP_WAITING');
    };
  }

  // Новая версия включилась по кнопке «Обновить» — перезагрузить страницу.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) location.reload();
  });

  function track(worker) {
    if (firstInstall) show(statusEl, 'preparing');
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' && firstInstall) {
        show(statusEl, 'ready');
        setTimeout(() => show(statusEl, ''), READY_VISIBLE_MS);
      } else if (worker.state === 'installed' && !firstInstall) {
        showUpdate(worker);
      } else if (worker.state === 'redundant' && firstInstall) {
        show(statusEl, 'failed');
      }
    });
  }

  navigator.serviceWorker
    .register(new URL('sw.js', ROOT), { scope: ROOT.href })
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      if (reg.installing) track(reg.installing);
      reg.addEventListener('updatefound', () => track(reg.installing));
    })
    .catch((err) => {
      console.error(err);
      if (firstInstall) show(statusEl, 'failed');
    });
}

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

function isIos() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function initInstall(install) {
  if (!install?.button) return;
  const { button, hint } = install;
  show(button, 'installButton');
  button.hidden = true;

  if (isStandalone()) {
    show(hint, 'installed');
    return;
  }
  show(hint, isIos() ? 'installIos' : 'installUnavailable');

  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // показываем свою кнопку в окне «Для родителей»
    deferred = e;
    button.hidden = false;
    show(hint, '');
  });
  button.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    button.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    button.hidden = true;
    show(hint, 'installed');
  });
}
