// Доступ к камере. Кадры остаются в браузере: ничего не записывается
// и не отправляется по сети.

let stream = null;

export async function startCamera(videoEl) {
  if (!window.isSecureContext) {
    throw new CameraError('INSECURE_CONTEXT');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('NOT_SUPPORTED');
  }

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (err) {
    throw new CameraError(mapError(err), err);
  }

  videoEl.srcObject = stream;
  await videoEl.play();
}

export function stopCamera(videoEl) {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  videoEl.srcObject = null;
}

export class CameraError extends Error {
  constructor(code, cause) {
    super(code);
    this.code = code;
    this.cause = cause;
  }
}

function mapError(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'PERMISSION_DENIED';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'NO_CAMERA';
    case 'NotReadableError':
      return 'CAMERA_BUSY';
    default:
      return 'UNKNOWN';
  }
}
