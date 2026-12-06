// Экран урока: выбор буквы, карточка буквы, засчитывание и переходы.

import { SUCCESS_HOLD_MS } from './config.js';
import { createLesson, createSuccessTracker, resolveLetter } from './lesson.js';
import { UI_TEXTS, describeChecks, shapeLabel } from './texts.js';

const $ = (id) => document.getElementById(id);

// shapes — эталоны урока; debug — режим отладки; letterParam — ?letter=…;
// onReferenceChange(shape | null) — сообщить камере, с чем сравнивать.
export function initLessonUI({ shapes, debug, letterParam, onReferenceChange }) {
  const el = {
    message: $('lesson-message'),
    picker: $('letter-picker'),
    card: $('letter-card'),
    title: $('letter-title'),
    video: $('reference-video'),
    descriptionHeading: $('description-heading'),
    description: $('letter-description'),
    descriptionSource: $('letter-description-source'),
    checksHeading: $('checks-heading'),
    checks: $('letter-checks'),
    done: $('lesson-done'),
    doneText: $('lesson-done-text'),
    restart: $('restart'),
    success: $('lesson-success'),
    scopeNote: $('scope-note'),
    nav: $('lesson-nav'),
    next: $('next'),
    skip: $('skip'),
  };

  el.picker.setAttribute('aria-label', UI_TEXTS.pickerLabel);
  el.descriptionHeading.textContent = UI_TEXTS.descriptionHeading;
  el.checksHeading.textContent = UI_TEXTS.checksHeading;
  el.scopeNote.textContent = UI_TEXTS.scopeNote;
  el.next.textContent = UI_TEXTS.next;
  el.skip.textContent = UI_TEXTS.skip;
  el.restart.textContent = UI_TEXTS.restart;

  const resolved = resolveLetter(shapes, letterParam);
  const lesson = createLesson(shapes, resolved.missing ? -1 : undefined);
  if (resolved.shape) lesson.select(resolved.shape.id);
  const success = createSuccessTracker(SUCCESS_HOLD_MS);

  // Сообщение над уроком: нет эталонов / нет эталона для буквы / режим отладки.
  function renderMessage() {
    if (shapes.length === 0) el.message.textContent = UI_TEXTS.noShapes;
    else if (resolved.missing && !lesson.current && !lesson.finished) {
      el.message.textContent = UI_TEXTS.letterMissing(resolved.missing);
    } else el.message.textContent = debug ? UI_TEXTS.debugNote : '';
  }

  function renderPicker() {
    el.picker.hidden = shapes.length === 0;
    el.picker.replaceChildren(
      ...shapes.map((shape) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'letter-button';
        btn.dataset.id = shape.id;
        btn.textContent = shapeLabel(shape);
        if (!shape.verified) {
          const tag = document.createElement('small');
          tag.textContent = ` (${UI_TEXTS.unverified})`;
          btn.append(tag);
        }
        if (lesson.isPassed(shape.id)) btn.classList.add('passed');
        btn.setAttribute('aria-pressed', String(lesson.current?.id === shape.id));
        btn.addEventListener('click', () => go(() => lesson.select(shape.id)));
        return btn;
      }),
    );
  }

  function renderVideo(shape) {
    if (shape.video) {
      const video = document.createElement('video');
      video.src = shape.video;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.controls = true;
      video.setAttribute('aria-label', UI_TEXTS.videoLabel(shapeLabel(shape)));
      el.video.replaceChildren(video);
      el.video.classList.remove('placeholder');
    } else {
      el.video.textContent = UI_TEXTS.videoPlaceholder;
      el.video.classList.add('placeholder');
    }
  }

  function renderCard() {
    const shape = lesson.current;
    el.card.hidden = !shape;
    if (!shape) return;
    el.title.textContent = shapeLabel(shape);
    renderVideo(shape);
    el.description.textContent = shape.description ?? UI_TEXTS.descriptionMissing;
    el.descriptionSource.textContent = shape.descriptionSource
      ? UI_TEXTS.descriptionBy(shape.descriptionSource)
      : '';
    el.checks.replaceChildren(
      ...describeChecks(shape).map((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        return li;
      }),
    );
  }

  function renderDone() {
    el.done.hidden = !lesson.finished;
    if (!lesson.finished) return;
    const { passed, total } = lesson.summary();
    el.doneText.textContent = UI_TEXTS.lessonDone(passed, total);
  }

  function renderNav() {
    const shape = lesson.current;
    el.nav.hidden = !shape;
    const passed = shape ? lesson.isPassed(shape.id) : false;
    el.skip.hidden = passed;
    el.next.hidden = !passed;
    el.success.textContent = passed ? UI_TEXTS.success : '';
  }

  function render() {
    renderMessage();
    renderPicker();
    renderCard();
    renderDone();
    renderNav();
  }

  // Любой переход: изменить состояние, перерисовать, сообщить камере,
  // перенести фокус на заголовок буквы или итог урока.
  function go(change) {
    change();
    success.reset();
    render();
    onReferenceChange(lesson.current);
    if (lesson.current) el.title.focus();
    else if (lesson.finished) el.doneText.focus();
  }

  el.next.addEventListener('click', () => go(() => lesson.next()));
  el.skip.addEventListener('click', () => go(() => lesson.next()));
  el.restart.addEventListener('click', () => go(() => lesson.restart()));

  render();
  onReferenceChange(lesson.current);

  return {
    // Вызывается на каждом кадре с показанным (устойчивым) результатом.
    handleResult(result, now) {
      const shape = lesson.current;
      if (!shape || lesson.isPassed(shape.id)) return;
      if (success.push(result?.code === 'OK', now)) {
        lesson.markPassed();
        renderPicker();
        renderNav();
        el.next.focus();
      }
    },
    // Камеру выключили: незаконченное удержание не засчитывается.
    resetHold() {
      success.reset();
    },
  };
}
