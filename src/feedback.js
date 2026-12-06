// Тексты подсказок по коду результата.
// ЧЕРНОВИК: формулировки должен проверить носитель РЖЯ.

const FINGER_ACCUSATIVE = {
  thumb: 'большой палец',
  index: 'указательный палец',
  middle: 'средний палец',
  ring: 'безымянный палец',
  pinky: 'мизинец',
};

const PALM_HINTS = {
  toward_camera: 'Поверните ладонь к камере.',
  away_from_camera: 'Поверните руку тыльной стороной к камере.',
  side: 'Поверните руку ребром к камере.',
};

export function feedbackText(result) {
  switch (result.code) {
    case 'HAND_NOT_VISIBLE':
      return 'Рука не видна. Поднимите руку так, чтобы вся кисть была в кадре.';
    case 'HAND_VISIBLE':
      return 'Рука в кадре.';
    case 'PALM_TURNED':
      return PALM_HINTS[result.target];
    case 'FINGER_NOT_STRAIGHT':
      return `Выпрямите ${FINGER_ACCUSATIVE[result.finger]}.`;
    case 'FINGER_NOT_BENT':
      return `Согните ${FINGER_ACCUSATIVE[result.finger]}.`;
    case 'OK':
      return 'Форма руки совпадает с эталоном.';
    default:
      return '';
  }
}
