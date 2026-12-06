# MediaPipe Tasks Vision (локальная копия)

Файлы хранятся в репозитории, чтобы приложение не обращалось к внешним
серверам: код, WASM и модель загружаются с того же адреса, что и страница.

| Файл | Источник |
| --- | --- |
| `vision_bundle.js`, `wasm/vision_wasm_internal.*`, `LICENSE`, `NOTICE` | npm `@mediapipe/tasks-vision@1.3.0` |
| `models/hand_landmarker.task` | https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task |

Лицензия: Apache-2.0 (см. `LICENSE` и `NOTICE`).

SHA-256:

```
3fafd86d571630b39ca04db9b4c86e78b08cee5aade8896f67e6adc806c058f6  vision_bundle.js
63ccda62678e13d5070d638e067406717c299a6e72936979d7c6efc4ae9c272d  wasm/vision_wasm_internal.js
c17c385bfc0000852dacf350f92c19a0e4bc353c2e17d96a866259bc9f68fe8e  wasm/vision_wasm_internal.wasm
fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1  models/hand_landmarker.task
```

Обновление: скачать новую версию пакета, заменить файлы, обновить таблицу и хеши.

`vision_bundle.js` — это `vision_bundle.mjs` из пакета, переименованный без
изменений: файлы `.js` любой статический сервер отдаёт как JavaScript, а `.mjs`
некоторые (например, `python -m http.server` на Python 3.11) отдают как
`text/plain`, и браузер отказывается загружать такой модуль.
