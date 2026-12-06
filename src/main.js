import { startCamera, stopCamera } from './camera.js';

const video = document.getElementById('camera');
const startBtn = document.getElementById('start');
const stopBtn = document.getElementById('stop');
const statusEl = document.getElementById('status');

const MESSAGES = {
  INSECURE_CONTEXT: 'Камера доступна только на localhost или по HTTPS.',
  NOT_SUPPORTED: 'Этот браузер не поддерживает доступ к камере.',
  PERMISSION_DENIED: 'Нет доступа к камере. Разрешите его в настройках браузера.',
  NO_CAMERA: 'Камера не найдена.',
  CAMERA_BUSY: 'Камера занята другим приложением.',
  UNKNOWN: 'Не удалось включить камеру.',
};

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

startBtn.addEventListener('click', async () => {
  startBtn.disabled = true;
  setStatus('Запрашиваем доступ к камере…');
  try {
    await startCamera(video);
    stopBtn.disabled = false;
    setStatus('Камера включена.');
  } catch (err) {
    console.error(err);
    startBtn.disabled = false;
    setStatus(MESSAGES[err.code] ?? MESSAGES.UNKNOWN, true);
  }
});

stopBtn.addEventListener('click', () => {
  stopCamera(video);
  stopBtn.disabled = true;
  startBtn.disabled = false;
  setStatus('Камера выключена.');
});

// Освобождаем камеру при уходе со страницы.
window.addEventListener('pagehide', () => stopCamera(video));
