// Работа без интернета (service worker sw.js) и установка приложения.
// Без DOM-зависимостей от конкретной страницы: все элементы необязательны.
// Service worker работает только в защищённом контексте: на localhost или
// по HTTPS. В остальных случаях страница работает как раньше, с сетью.

import { PWA_TEXTS as T } from './texts.js';

const ROOT = new URL('../', import.meta.url);
const READY_VISIBLE_MS = 5000;

function show(el, text) {
  if (!el) return;
  el.textContent = text;
  el.hidden = !text;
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
    update.text.textContent = T.update;
    update.button.textContent = T.updateButton;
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
    if (firstInstall) show(statusEl, T.preparing);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' && firstInstall) {
        show(statusEl, T.ready);
        setTimeout(() => show(statusEl, ''), READY_VISIBLE_MS);
      } else if (worker.state === 'installed' && !firstInstall) {
        showUpdate(worker);
      } else if (worker.state === 'redundant' && firstInstall) {
        show(statusEl, T.failed);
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
      if (firstInstall) show(statusEl, T.failed);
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
  button.textContent = T.installButton;
  button.hidden = true;

  if (isStandalone()) {
    show(hint, T.installed);
    return;
  }
  show(hint, isIos() ? T.installIos : T.installUnavailable);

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
    show(hint, T.installed);
  });
}
