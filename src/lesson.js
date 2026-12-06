// Логика урока без DOM: текущая буква, переходы, засчитанные буквы.

// shapes — эталоны урока по порядку. startIndex = -1 — буква не выбрана
// (например, по ссылке запрошена буква, для которой нет эталона).
export function createLesson(shapes, startIndex = shapes.length ? 0 : -1) {
  let index = startIndex;
  let finished = false;
  const passed = new Set();

  return {
    get shapes() {
      return shapes;
    },
    get current() {
      return finished ? null : (shapes[index] ?? null);
    },
    get finished() {
      return finished;
    },
    isPassed(id) {
      return passed.has(id);
    },
    // Выбрать букву по id. Возвращает false, если такой нет.
    select(id) {
      const i = shapes.findIndex((s) => s.id === id);
      if (i === -1) return false;
      index = i;
      finished = false;
      return true;
    },
    // Засчитать текущую букву.
    markPassed() {
      const shape = this.current;
      if (shape) passed.add(shape.id);
    },
    // Перейти к следующей букве; после последней урок завершается.
    next() {
      if (finished || shapes.length === 0) return;
      if (index + 1 >= shapes.length) finished = true;
      else index += 1;
    },
    restart() {
      passed.clear();
      finished = false;
      index = shapes.length ? 0 : -1;
    },
    summary() {
      return { passed: passed.size, total: shapes.length };
    },
  };
}

// Параметр ?letter=… из адреса: найти эталон по букве.
//   { shape }      — эталон найден;
//   { missing: L } — буква указана, но проверенного эталона для неё нет;
//   {}             — буква не указана.
export function resolveLetter(shapes, letterParam) {
  const letter = (letterParam ?? '').trim().toUpperCase();
  if (!letter) return {};
  const shape = shapes.find((s) => s.letter === letter);
  return shape ? { shape } : { missing: letter };
}

// Засчитывает букву, когда результат OK держится holdMs подряд.
// push(isOk, now) возвращает true один раз — в момент, когда время набралось.
export function createSuccessTracker(holdMs) {
  let okSince = null;
  let fired = false;
  return {
    push(isOk, now) {
      if (!isOk) {
        okSince = null;
        return false;
      }
      okSince ??= now;
      if (!fired && now - okSince >= holdMs) {
        fired = true;
        return true;
      }
      return false;
    },
    reset() {
      okSince = null;
      fired = false;
    },
  };
}
