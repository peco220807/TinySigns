// Панель отладки: углы и состояния пальцев, поворот ладони.
// Включается адресом ?debug. Нужна, чтобы подбирать пороги на живой руке.

import { FINGERS } from './handshape.js';

export const FINGER_NAMES = {
  thumb: 'Большой',
  index: 'Указательный',
  middle: 'Средний',
  ring: 'Безымянный',
  pinky: 'Мизинец',
};

const STATE_NAMES = { straight: 'прямой', half: 'полусогнут', bent: 'согнут' };
const HAND_NAMES = { left: 'левая', right: 'правая' };
const PALM_NAMES = {
  toward_camera: 'к камере',
  away_from_camera: 'от камеры',
  side: 'боком',
};

const UPDATE_MS = 150; // чаще обновлять бессмысленно: цифры не успеть прочитать

export function isDebugMode() {
  return new URLSearchParams(location.search).has('debug');
}

// Возвращает функцию update(shape) или null, если режим отладки выключен.
export function initDebugPanel(root) {
  if (!isDebugMode()) return null;
  root.hidden = false;

  const rows = {};
  const tbody = root.querySelector('tbody');
  for (const finger of FINGERS) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<th scope="row">${FINGER_NAMES[finger]}</th><td></td><td></td>`;
    tbody.append(tr);
    rows[finger] = tr.querySelectorAll('td');
  }
  const handEl = root.querySelector('[data-debug="hand"]');
  const palmEl = root.querySelector('[data-debug="palm"]');

  let lastUpdate = 0;
  return function update(shape) {
    const now = performance.now();
    if (now - lastUpdate < UPDATE_MS) return;
    lastUpdate = now;

    for (const finger of FINGERS) {
      const [angleTd, stateTd] = rows[finger];
      const f = shape?.fingers[finger];
      angleTd.textContent = f ? `${Math.round(f.flexion)}°` : '—';
      stateTd.textContent = f ? STATE_NAMES[f.state] : '—';
    }
    handEl.textContent = shape ? (HAND_NAMES[shape.hand] ?? 'не определена') : '—';
    palmEl.textContent = shape
      ? `${PALM_NAMES[shape.palm.facing]} (${Math.round(shape.palm.angle)}° от направления на камеру)`
      : '—';
  };
}
