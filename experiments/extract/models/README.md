# Модели только для извлечения

Используются только в `experiments/extract/` при подготовке данных. В
приложение не попадают и в кэш PWA не входят.

| Файл | Зачем | Источник |
| --- | --- | --- |
| `blaze_face_short_range.tflite` | рамка головы на записях `samples/words` для анимации «Тони показывает жест»; изображение лица не сохраняется | https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite |

Лицензия: Apache-2.0 (MediaPipe, Google), как у `public/vendor/mediapipe`.

SHA-256:

```
b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f  blaze_face_short_range.tflite
```
