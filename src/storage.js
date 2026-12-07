// Хранилище прогресса: только localStorage этого браузера, никуда не
// отправляется. Если localStorage недоступен (запрещён, приватный режим,
// переполнен), данные живут в памяти до закрытия страницы, а persistent
// становится false — страница пишет об этом пользователю.

const PREFIX = 'tinysigns.';

// localStorage, если он реально работает, иначе null.
export function browserStorage() {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    const probe = `${PREFIX}probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return null;
  }
}

// backend — объект с getItem/setItem (localStorage) или null.
// onFallback() вызывается один раз, когда хранилище перестало сохранять.
export function createStorage(backend = browserStorage(), { onFallback } = {}) {
  const memory = new Map();
  let persistent = Boolean(backend);

  function fallback() {
    if (!persistent) return;
    persistent = false;
    onFallback?.();
  }

  return {
    get persistent() {
      return persistent;
    },
    get(key, defaultValue) {
      if (memory.has(key)) return structuredClone(memory.get(key));
      if (!persistent) return defaultValue;
      try {
        const raw = backend.getItem(PREFIX + key);
        return raw === null ? defaultValue : JSON.parse(raw);
      } catch {
        return defaultValue; // испорченная запись: начинаем с пустого значения
      }
    },
    set(key, value) {
      memory.set(key, structuredClone(value));
      if (!persistent) return;
      try {
        backend.setItem(PREFIX + key, JSON.stringify(value));
      } catch {
        fallback();
      }
    },
  };
}
